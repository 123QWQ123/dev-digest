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

## 2026-12-09 · Post-run: T14 demo → SPEC-02/03 (spec-creator) → review rounds 5–6 → /pr-self-review ×2 → PR #13 · session 0316569f (segment after 19:10)
| Metric | Value |
|---|---|
| Agent runs | 23: spec-creator ×1 (+2 resumes) ‖ researcher ×4 (one wave) · implementer ×2 (fix rounds 5, 6) · PRSR general-purpose/Haiku ×16 (11 full in 2 waves + 5 cached re-run) |
| Tokens (input / cache write / cache read / output) | subagents 450 / 1 537 463 / 11 589 084 / 233 085 (13.4 M) · main ≈ 25.2 M (whole-session main 47.6 M minus 22.4 M in the previous block) · source: deep logs |
| By model | haiku-5-5 7.3 M (PRSR) · opus-5-5 4.1 M spec-creator + ≈ 25.2 M main · sonnet-5-5 1.95 M (implementer 1.0 M, researchers 0.9 M) |
| Cache efficiency | subagents 88 % (Haiku reviewers each start cold: 40–125 k cache write apiece) · whole session 96 % |
| Duration | ≈ 1 h 40 min wall; spec-creator 1 303 s incl. resumes; PRSR full ≈ 4 min, cached re-run ≈ 25 s |
| Review rounds · findings | 2 · round 5 (external cross-model): 5 → fixed 4 / deferred 1 (spec change) · round 6 (PRSR): 11 major + 13 minor → fixed 1 / deferred rest · re-run: +4 major (deferred) · regressions from fixes 0 |
| AC coverage | SPEC-01 22/22 (AC-20 demo, run 4db2112f) · SPEC-02 17 AC / SPEC-03 23 AC drafted, 0 open questions |

- Went well: spec-creator + 4 parallel researchers turned a one-line lab item into two specs with 8 code↔prompt conflicts surfaced (route clash, stale prompt template, missing contract fields); blocking-questions-first dialogue closed 16 NCs in 3 rounds; PRSR cache made the re-run ~13× cheaper (0.57 M vs 7.3 M); PRSR (Haiku) caught a real data-loss bug that 4 /code-review rounds, arch-review and plan-verifier missed (Settings Save overwrote the saved budget while loading).
- Hard: external review found 3 real defects after plan-verifier — 2 of them (unbounded reads, stat→read TOCTOU) had been deferred as "minor" in rounds 3–4 and came back; spec-creator's own accepted recommendations conflicted (conventions as input vs drop order) → an extra question round; 29 AC > ~15 threshold → split only after the user asked; Haiku reviewers produced convention false positives (Tailwind vs project `s.*` styles; "1–3 tests per component" vs AC-named tests); implementer confirmed red-before-fix for only 1 of 4 regression tests in round 5; `workflow-retro` unrouted in PRSR; main session again on Opus (≈ 25 M).
- Proposals (status: proposed):
  1) run-plan triage: a security-tagged finding (symlink/TOCTOU, unbounded I/O, injection) is never auto-deferred as minor — ask with "fix" recommended → `.claude/skills/run-plan/references/review-rounds.md`.
  2) Fix-round prompt: require "red before fix" evidence per regression test (test name + failing assertion) in the report → `.claude/skills/run-plan/references/prompts.md`.
  3) ux-states-a11y + implementer self-check: every form backed by a query defines loading and error states and cannot submit before data loaded → `.claude/skills/ux-states-a11y/SKILL.md`, `.claude/agents/implementer.md`.
  4) Reconcile skill rules with project conventions so PRSR stops flagging them: `s.*` style objects allowed (react-best-practices), AC-ID-named tests allowed beyond 1–3 per component (react-testing-library) → the two SKILL.md files or a `.pr-self-review-ignore.json` entry with reasons.
  5) Add `workflow-retro` to PRSR `notReviewSkills` → `.claude/skills/pr-self-review/routing.json`.
  6) spec-creator: before returning, check its recommended answers against each other and propose the split when AC > 15 in the first draft → `.claude/agents/spec-creator.md`.
  7) PRSR reviewers on Haiku: pass the per-skill file list and the skill's rule summary in the prompt so each agent does not re-read all references cold (largest: typescript-expert 1.16 M, security 1.1 M) → `.claude/skills/pr-self-review/SKILL.md` step 3.
