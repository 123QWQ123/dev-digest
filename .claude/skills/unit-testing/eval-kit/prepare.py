#!/usr/bin/env python3
"""Lay out one eval iteration of the unit-testing skill.

For every case in ../evals/ it creates
  <workspace>/iteration-N/<case>/eval_metadata.json
  <workspace>/iteration-N/<case>/<config>[/run-K]/outputs/   (fixtures copied in)
  <workspace>/iteration-N/<case>/<config>[/run-K]/run_prompt.md  (text for the executor subagent)

Usage:
  prepare.py                     # next iteration, all cases, with_skill + without_skill, 1 run
  prepare.py --cases a,b         # only these cases
  prepare.py --runs 3            # 3 runs per configuration (run-1..run-3)
  prepare.py --baseline old_skill  # snapshot the current skill and compare against it
"""
import argparse
import json
import os
import pathlib
import re
import shutil
import sys

KIT = pathlib.Path(__file__).resolve().parent
SKILL = KIT.parent
EVALS = SKILL / "evals"
WORKSPACE = SKILL.parent / f"{SKILL.name}-workspace"
REPO = SKILL.parents[2]
VITEST_NODE_MODULES = REPO / "reviewer-core" / "node_modules"


def cases():
    return sorted(p for p in EVALS.iterdir() if (p / "prompt.md").exists())


def prompt_text(case):
    body = (case / "prompt.md").read_text().split("---", 2)[2].strip()
    return re.sub(r"\n*Input files:.*$", "", body, flags=re.S).strip()


def assertions(case):
    out = []
    for g in sorted((case / "graders").glob("*.md")):
        text = g.read_text().split("---", 2)[2].strip()
        if not text.startswith("The result matches this description:"):
            out.append(text)
    return out


def run_prompt(config, skill_path, task, fixtures, outputs):
    test_names = ", ".join(f.stem + ".test.ts" for f in fixtures)
    lines = []
    if config == "without_skill":
        lines.append(f"Execute this task (baseline run: do NOT use the Skill tool and do NOT read anything under {SKILL.parent}/):")
    else:
        lines.append("Execute this task:")
        lines.append(f"- Skill path: {skill_path} — read its SKILL.md first and follow it.")
    lines += [
        f"- Task: {task}",
        f"- Input files: {', '.join(str(outputs / f.name) for f in fixtures)}",
        f"- Save outputs to: {outputs}/",
        f"- Outputs to save: {test_names} next to the input file (import it as './<name>').",
        f"- Run the tests with: cd {outputs} && {WORKSPACE / 'node_modules/.bin/vitest'} run --root .",
        "Do not modify the input files or any file outside the outputs dir. Do not commit. "
        "Finish with a short report of what you covered and the test run result.",
    ]
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--iteration", type=int)
    ap.add_argument("--cases")
    ap.add_argument("--runs", type=int, default=1)
    ap.add_argument("--baseline", choices=["without_skill", "old_skill"], default="without_skill")
    a = ap.parse_args()

    WORKSPACE.mkdir(exist_ok=True)
    nm = WORKSPACE / "node_modules"
    if not nm.exists():
        if not VITEST_NODE_MODULES.exists():
            sys.exit(f"missing {VITEST_NODE_MODULES}: run `npm ci` in reviewer-core first")
        nm.symlink_to(os.path.relpath(VITEST_NODE_MODULES, WORKSPACE))

    existing = [int(p.name.split("-")[1]) for p in WORKSPACE.glob("iteration-*")]
    n = a.iteration or (max(existing, default=0) + 1)
    it = WORKSPACE / f"iteration-{n}"
    if it.exists():
        sys.exit(f"{it} already exists; pick another --iteration or delete it")

    baseline_skill = None
    if a.baseline == "old_skill":
        baseline_skill = WORKSPACE / f"skill-snapshot-{n}"
        shutil.copytree(SKILL, baseline_skill, ignore=shutil.ignore_patterns("evals", "eval-kit"))

    wanted = set(a.cases.split(",")) if a.cases else None
    for case in cases():
        if wanted and case.name not in wanted:
            continue
        fixtures = sorted((case / "files").glob("*.ts"))
        cdir = it / case.name
        cdir.mkdir(parents=True)
        (cdir / "eval_metadata.json").write_text(json.dumps(
            {"eval_name": case.name, "prompt": prompt_text(case), "assertions": assertions(case)},
            ensure_ascii=False, indent=2))
        for config, skill_path in [("with_skill", SKILL), (a.baseline, baseline_skill)]:
            for r in range(1, a.runs + 1):
                rdir = cdir / config / (f"run-{r}" if a.runs > 1 else "")
                outputs = rdir / "outputs"
                outputs.mkdir(parents=True)
                for f in (case / "files").iterdir():
                    shutil.copy(f, outputs / f.name)
                (rdir / "run_prompt.md").write_text(
                    run_prompt(config, skill_path, prompt_text(case), fixtures, outputs))
        print(f"prepared {cdir.relative_to(WORKSPACE)}")
    print(f"\niteration dir: {it}")
    print("next: spawn one subagent per run_prompt.md (all in one turn), then record_timing.py, grade.py, report.sh")


if __name__ == "__main__":
    main()
