#!/usr/bin/env python3
"""Grade every run of an iteration and write <run-dir>/grading.json.

Each assertion is a file evals/<case>/graders/NN-<slug>.md. Who decides it:

  1. type: regex           -> evaluated here exactly as `claude plugin eval` does
                              (pattern / match / flags over the run's files: target: files)
  2. slug in CODE_CHECKS   -> a Python check below (only tests-pass: it has to run vitest)
  3. any other type: llm   -> an LLM judge: one `claude -p` call per run with all such
                              assertions, the fixture, the tests and the vitest output.
                              The verdict is cached in <run-dir>/llm_judgement.json;
                              pass --rejudge to call the judge again.

Every evidence string starts with [regex], [code] or [llm] so the viewer shows who decided.

Usage: grade.py <workspace>/iteration-N [--judge-model sonnet] [--rejudge] [--no-llm]
"""
import argparse
import concurrent.futures
import json
import pathlib
import re
import subprocess

KIT = pathlib.Path(__file__).resolve().parent
EVALS = KIT.parent / "evals"


# ---------- grader files ----------

def parse_grader(path):
    _, head, body = path.read_text().split("---", 2)
    meta = {}
    for line in head.strip().splitlines():
        k, _, v = line.partition(":")
        v = v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
            v = v[1:-1]
        meta[k.strip()] = v
    return {"slug": path.stem.split("-", 1)[1], "meta": meta, "text": body.strip()}


def graders(case):
    for g in sorted((EVALS / case / "graders").glob("*.md")):
        gr = parse_grader(g)
        if not gr["text"].startswith("The result matches this description:"):
            yield gr


# ---------- regex graders (same semantics as claude plugin eval, target: files) ----------

def regex_grade(gr, outputs):
    m = gr["meta"]
    if m.get("target", "last_message") != "files":
        return None, "target last_message is not available here"
    flags = 0
    for ch in m.get("flags", ""):
        flags |= {"i": re.I, "m": re.M, "s": re.S}.get(ch, 0)
    text = "\n".join(p.read_text(errors="replace") for p in sorted(outputs.rglob("*")) if p.is_file())
    hits = len(re.findall(m["pattern"], text, flags))
    mode = m.get("match", "contains")
    if mode == "contains":
        ok = hits > 0
    elif mode == "not_contains":
        ok = hits == 0
    else:
        ok = hits == int(mode.split(":")[1])
    return ok, f"{hits} match(es) of /{m['pattern']}/ ({mode})"


# ---------- code checks: (ctx) -> (passed, evidence) ----------
# Only what a regex cannot decide. Everything mechanical belongs in a regex grader.

def tests_pass(c):
    v = c["vitest"]
    return v["code"] == 0 and bool(c["src"]), f"exit {v['code']}; {v['summary']}"


CODE_CHECKS = {f.__name__.replace("_", "-"): f for f in [tests_pass]}


# ---------- LLM judge ----------

JUDGE_PROMPT = """You are a strict grader of unit tests written by an AI agent.
Decide each assertion below from the material that follows. Rules:
- PASS only with concrete evidence in the test file; quote or cite line content in the evidence.
- Surface compliance is a FAIL (e.g. a comment exists but only restates the code).
- Judge each assertion on its own. Do not reward or punish for things it does not mention.

Assertions:
{assertions}

=== Function under test ({fixture_names}) ===
{fixture}

=== Test file(s) written by the agent ===
{tests}

=== vitest output ===
{vitest}

Reply with JSON only, no prose and no code fence:
{{"results": [{{"id": <number>, "passed": <true|false>, "evidence": "<one or two sentences>"}}],
  "eval_feedback": "<optional: an assertion that is too weak or an important gap no assertion checks, else empty>"}}
"""


def judge(run, items, ctx, model, rejudge):
    cache = run / "llm_judgement.json"
    key = [g["text"] for g in items]
    if cache.exists() and not rejudge:
        cached = json.loads(cache.read_text())
        if cached.get("assertions") == key and cached.get("model") == model:
            return cached
    prompt = JUDGE_PROMPT.format(
        assertions="\n".join(f"{i}. {t}" for i, t in enumerate(key, 1)),
        fixture_names=", ".join(p.name for p in ctx["fixtures"]),
        fixture="\n\n".join(p.read_text() for p in ctx["fixtures"]),
        tests=ctx["src"] or "(no test file)",
        vitest=ctx["vitest"]["tail"],
    )
    r = subprocess.run(
        ["claude", "-p", "--model", model, "--tools", "", "--no-session-persistence",
         "--strict-mcp-config", "--setting-sources", "", "--output-format", "json"],
        input=prompt, capture_output=True, text=True, timeout=300)
    envelope = json.loads(r.stdout)
    text = envelope.get("result", "")
    parsed = json.loads(text[text.index("{"): text.rindex("}") + 1])
    out = {"model": model, "assertions": key, "cost_usd": envelope.get("total_cost_usd"), **parsed}
    cache.write_text(json.dumps(out, indent=2, ensure_ascii=False))
    return out


# ---------- driver ----------

def run_vitest(outputs, vitest_bin):
    r = subprocess.run([str(vitest_bin), "run", "--root", "."], cwd=outputs, capture_output=True, text=True)
    summary = re.findall(r"Tests\s+.*", r.stdout)
    tail = "\n".join((r.stdout + r.stderr).strip().splitlines()[-40:])
    return {"code": r.returncode, "summary": summary[-1].strip() if summary else "no summary", "tail": tail}


def run_dirs(case_dir):
    for p in sorted(case_dir.glob("*/outputs")) + sorted(case_dir.glob("*/run-*/outputs")):
        yield p.parent


def grade_run(case, case_dir, run, vitest_bin, args):
    outputs = run / "outputs"
    tests = sorted(outputs.glob("*.test.ts"))
    fixtures = [p for p in sorted(outputs.glob("*.ts")) if not p.name.endswith(".test.ts")]
    ctx = {"src": "\n".join(t.read_text() for t in tests), "fixtures": fixtures,
           "vitest": run_vitest(outputs, vitest_bin)}
    res, llm_items, skipped = {}, [], []
    gs = list(graders(case))
    for g in gs:
        if g["meta"].get("type") == "regex":
            ok, ev = regex_grade(g, outputs)
            res[g["slug"]] = (ok, f"[regex] {ev}")
        elif g["slug"] in CODE_CHECKS:
            ok, ev = CODE_CHECKS[g["slug"]](ctx)
            res[g["slug"]] = (ok, f"[code] {ev}")
        elif g["meta"].get("type") == "llm" and not args.no_llm:
            llm_items.append(g)
        else:
            skipped.append(g["slug"])
    feedback = ""
    if llm_items:
        verdict = judge(run, llm_items, ctx, args.judge_model, args.rejudge)
        by_id = {r["id"]: r for r in verdict["results"]}
        for i, g in enumerate(llm_items, 1):
            r = by_id.get(i, {"passed": False, "evidence": "judge returned no verdict"})
            res[g["slug"]] = (bool(r["passed"]), f"[llm] {r['evidence']}")
        feedback = verdict.get("eval_feedback") or ""
    exps = [{"text": g["text"], "passed": bool(res[g["slug"]][0]), "evidence": res[g["slug"]][1]}
            for g in gs if g["slug"] in res]
    p = sum(e["passed"] for e in exps)
    out = {"expectations": exps,
           "summary": {"passed": p, "failed": len(exps) - p, "total": len(exps),
                       "pass_rate": round(p / len(exps), 2) if exps else 0}}
    if feedback:
        out["eval_feedback"] = {"suggestions": [], "overall": feedback}
    (run / "grading.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
    return case, str(run.relative_to(case_dir)), exps, skipped, feedback


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("iteration")
    ap.add_argument("--judge-model", default="sonnet")
    ap.add_argument("--rejudge", action="store_true")
    ap.add_argument("--no-llm", action="store_true", help="skip llm graders (free, partial grading)")
    args = ap.parse_args()
    it = pathlib.Path(args.iteration).resolve()
    vitest_bin = it.parent / "node_modules/.bin/vitest"

    jobs = []
    for case_dir in sorted(p for p in it.iterdir() if (p / "eval_metadata.json").exists()):
        meta_path = case_dir / "eval_metadata.json"
        meta = json.loads(meta_path.read_text())
        meta["assertions"] = [g["text"] for g in graders(case_dir.name)]
        meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
        jobs += [(case_dir.name, case_dir, run) for run in run_dirs(case_dir)]

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda j: grade_run(*j, vitest_bin, args), jobs))

    for case, run, exps, skipped, feedback in results:
        p = sum(e["passed"] for e in exps)
        print(f"{case:26} {run:22} {p}/{len(exps)}")
        for e in exps:
            if not e["passed"]:
                print(f"    FAIL {e['text'][:70]} | {e['evidence'][:160]}")
        if skipped:
            print(f"    NOT GRADED: {', '.join(skipped)}")
        if feedback:
            print(f"    judge on the evals: {feedback[:300]}")


if __name__ == "__main__":
    main()
