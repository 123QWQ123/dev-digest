#!/usr/bin/env python3
"""Token / time usage of a Claude Code session and all its subagents, read from disk.

Usage: python3 -I session_usage.py [--session <id>] [--project-dir <path>] [--no-follow]

Reads ~/.claude/projects/<project-slug>/<session>.jsonl and <session>/subagents/agent-*.jsonl
(+ .meta.json). Assistant records are de-duplicated by message.id (streamed chunks repeat usage).
Follows `derived-from` records (sessions continued after /clear) unless --no-follow.
Prints markdown tables. Read-only; writes nothing.
"""
import argparse
import json
import os
import sys
from collections import defaultdict
from datetime import datetime
from pathlib import Path

FIELDS = ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")


def project_dir(cwd: str) -> Path:
    slug = cwd.replace("/", "-").replace(".", "-")
    return Path.home() / ".claude" / "projects" / slug


def parse_ts(s):
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except Exception:
        return None


def read_transcript(path: Path):
    usage = defaultdict(int)
    seen, models = set(), defaultdict(int)
    turns = tools = 0
    first = last = None
    derived = []
    with path.open() as fh:
        for line in fh:
            try:
                d = json.loads(line)
            except ValueError:
                continue
            if d.get("type") == "derived-from":
                derived += [s.get("id") for s in d.get("sessions", []) if s.get("id")]
            ts = parse_ts(d["timestamp"]) if d.get("timestamp") else None
            if ts:
                first = first or ts
                last = ts
            if d.get("type") != "assistant":
                continue
            msg = d.get("message") or {}
            content = msg.get("content") or []
            if isinstance(content, list):
                tools += sum(1 for c in content if isinstance(c, dict) and c.get("type") == "tool_use")
            mid = msg.get("id")
            if mid in seen or not msg.get("usage"):
                continue
            seen.add(mid)
            turns += 1
            u = msg["usage"]
            for f in FIELDS:
                usage[f] += int(u.get(f) or 0)
            models[msg.get("model") or "?"] += sum(int(u.get(f) or 0) for f in FIELDS)
    dur = (last - first).total_seconds() if first and last else 0
    return {"usage": usage, "turns": turns, "tools": tools, "start": first, "dur": dur,
            "models": models, "derived": derived}


def fmt(n):
    return f"{n:,}".replace(",", " ")


def row(name, kind, model, r):
    u = r["usage"]
    start = r["start"].strftime("%H:%M:%S") if r["start"] else "—"
    return (f"| {name} | {kind} | {model} | {r['turns']} | {fmt(u['input_tokens'])} | "
            f"{fmt(u['cache_creation_input_tokens'])} | {fmt(u['cache_read_input_tokens'])} | "
            f"{fmt(u['output_tokens'])} | {r['tools']} | {start} | {int(r['dur'])} s |")


def analyse(pdir: Path, session: str, follow: bool, done: set):
    if session in done:
        return
    done.add(session)
    main = pdir / f"{session}.jsonl"
    if not main.exists():
        print(f"(session {session} not found)")
        return
    m = read_transcript(main)
    print(f"\n## Session {session[:8]}\n")
    print("| Agent | Type | Model | Turns | Input | Cache write | Cache read | Output | Tools | Start | Duration |")
    print("|---|---|---|---|---|---|---|---|---|---|---|")
    total = defaultdict(int)
    by_model = defaultdict(int, m["models"])
    print(row("main", "main", "/".join(sorted(m["models"])) or "?", m))
    for f in FIELDS:
        total[f] += m["usage"][f]
    sub = pdir / session / "subagents"
    agents = []
    for t in sorted(sub.glob("agent-*.jsonl")) if sub.exists() else []:
        meta_p = sub / (t.name[:-len(".jsonl")] + ".meta.json")
        meta = json.loads(meta_p.read_text()) if meta_p.exists() else {}
        r = read_transcript(t)
        agents.append((r["start"].timestamp() if r["start"] else float("inf"), t, meta, r))
    agents.sort(key=lambda a: a[0])
    for _, t, meta, r in agents:
        name = (meta.get("description") or t.stem)[:40]
        kind = meta.get("agentType") or ("forked-skill" if (sub / (t.stem + ".forked-skill.json")).exists() else "?")
        model = "/".join(sorted(r["models"])) or meta.get("model", "?")
        print(row(name, kind, model, r))
        for f in FIELDS:
            total[f] += r["usage"][f]
        for k, v in r["models"].items():
            by_model[k] += v
    cr, inp, cw = total["cache_read_input_tokens"], total["input_tokens"], total["cache_creation_input_tokens"]
    eff = cr / (cr + inp + cw) * 100 if (cr + inp + cw) else 0
    print(f"\n**Totals** — input {fmt(inp)} · cache write {fmt(cw)} · cache read {fmt(cr)} · "
          f"output {fmt(total['output_tokens'])} · cache efficiency {eff:.0f}% · subagents {len(agents)}")
    print("\n**By model (all token kinds)** — " + " · ".join(f"{k}: {fmt(v)}" for k, v in sorted(by_model.items())))
    if follow:
        for prev in m["derived"]:
            analyse(pdir, prev, follow, done)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--session")
    ap.add_argument("--project-dir")
    ap.add_argument("--no-follow", action="store_true")
    a = ap.parse_args()
    pdir = Path(a.project_dir) if a.project_dir else project_dir(os.getcwd())
    if not pdir.exists():
        sys.exit(f"project log dir not found: {pdir}")
    session = a.session
    if not session:
        newest = max(pdir.glob("*.jsonl"), key=lambda p: p.stat().st_mtime, default=None)
        if not newest:
            sys.exit("no session logs found")
        session = newest.stem
    analyse(pdir, session, not a.no_follow, set())


if __name__ == "__main__":
    main()
