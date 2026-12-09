# Workflow retros — ledger

Append-only. One block per `/workflow-retro` run (newest last). Written by the `workflow-retro` skill.

## 2026-12-09 · SDD SPEC-01 Project Context (spec → plan → /run-plan) · session 0316569f
| Metric | Value |
|---|---|
| Agent runs | 18: implementation-planner ×1 · implementer ×7 (G0, G1 ‖ G2, 3 fix rounds, 1 verify-gap) · architecture-reviewer ×4 · /code-review ×4 · plan-verifier ×1 · doc-writer ×1 (still running at retro time) |
| Tokens (input / cache write / cache read / output) | 968 / 1 871 721 / 52 345 733 / 440 115 · source: deep logs |
| By model | opus-5-5 33.8 M (main 22.4 M, planner 7.9 M, /code-review 3.5 M) · sonnet-5-5 20.9 M |
| Cache efficiency | 97 % |
| Duration | ~1 h 47 min (main), G1 ‖ G2 in parallel ~7.4 min each |
| Review rounds · findings | 4 (limit 2) · 25 review + 2 verifier: fixed 17 / deferred 10 / regressions from fixes 4 |
| AC coverage | 21/22 (AC-20 manual demo pending) |

- Went well: G1 ‖ G2 parallel after G0 (contracts first) — no conflicts; /code-review found real bugs every round (races, symlink read, path normalisation); plan-verifier caught a spec↔plan mismatch (`&` in label) and untested plan claims; 97 % cache efficiency.
- Hard: orchestration ran on Opus (main 22.4 M of 54.7 M) although run-plan recommends Sonnet; fix rounds cost ~5.8 M cache read (~11 %) and 4 of them were regressions caused by earlier fixes (optimistic save hook took 3 iterations until simplified); `agent-check.sh … test <repo-root path>` passed with 0 tests, so some early "green" it-runs were empty; fix round 2 implementer skipped the project skills; the 600+ line plan was re-read by every agent.
- Arch-reviewer: 0 findings in all 4 rounds (~0.4 M total) — cheap, keep for round 1, optional for re-reviews without new imports.
- Proposals (status: proposed):
  1) Run `/run-plan` in a new Sonnet session (orchestrator + /code-review on Sonnet) → expected ~−40 % Opus tokens → user habit / run-plan SKILL.md "Cost" note already says so; make it a preflight check.
  2) `scripts/agent-check.sh`: when file args are given and vitest matched 0 tests, fail instead of `--passWithNoTests` → removes vacuous greens.
  3) run-plan fix-round prompt: list the skills to invoke (from routing.json for the files in the fix list) and require "Skills applied" in the report → `.claude/skills/run-plan/references/prompts.md`.
  4) implementation-planner: for optimistic UI / concurrent saves, fix the simplest strategy in the plan up front (serialize per owner + refetch on failure) → `.claude/agents/implementation-planner.md`; client INSIGHTS entry added.
  5) implementation-planner self-check: every spec edge case (not only ACs) maps to a task or test → `.claude/agents/implementation-planner.md`.
  6) spec-creator design review: list every visible element of each mockup (headers, footers, counters) and map it to an AC or non-goal → `.claude/agents/spec-creator.md` (AC-22 footer was missed).
  7) Keep `## Run state` / `## Review round N` in a sibling `<plan>.run.md` so implementers don't re-read the growing log → run-plan review-rounds.md.
