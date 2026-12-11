# Retro proposals — consolidated backlog

Source: the four blocks in [ledger.md](ledger.md) (2026-12-09 SPEC-01 · 2026-12-09 post-run · 2026-12-10 SPEC-04 ·
2026-12-10 SPEC-05), deduplicated. State checked against the code on 2026-12-10: **none applied yet**.
Status per item: `proposed` → `applied (<commit>)` / `rejected (<reason>)`. Edit only the Status column.

★ = recommended first (cheap, closes repeated problems).

## A. `/run-plan` — `.claude/skills/run-plan/SKILL.md`, `references/review-rounds.md`, `references/prompts.md`

| # | Proposal | Target | Evidence | Status |
|---|---|---|---|---|
| 1 ★ | R0 preflight: if the session model is Opus, ask before starting and offer `/model sonnet` (today only a "Cost" note) | `SKILL.md` R0 | 4 runs in a row on Opus; 19–27 M Opus tokens per run | applied (87019f2) |
| 2 ★ | Record the HEAD at R0 as `Run start` in Run state; round-1 `/code-review` reviews `<run start>..HEAD`, not branch vs main | `SKILL.md` R2, `prompts.md` | SPEC-05 round 1: 8.0 M Opus, 4 of 6 findings in another feature's code | applied (87019f2) |
| 3 ★ | Triage: pre-existing findings and concurrency/consistency fixes outside the plan's ACs → Follow-ups / own spec, never a fix round; a 2nd regression from a fix in the same area stops the run | `review-rounds.md` | SPEC-05: 5 regressions from fixes, head_sha fixed twice then reverted; SPEC-04 R1-2 came back | applied (87019f2; gap closed in the "retro gaps" commit) |
| 4 | A security-tagged finding (symlink/TOCTOU, unbounded I/O, injection) is never auto-deferred as minor — ask with "fix" recommended | `review-rounds.md` | SPEC-01: 2 deferred minors came back from the external review | applied (87019f2) |
| 5 | Fix-round items on concurrency: state the invariant, the timeout/cancel behaviour and a fake-timer test before the fix | `prompts.md` (implementer — fix round) | SPEC-05 chain R2-2 → R3-4 → R4-1 | applied (87019f2) |
| 6 ★ | Fix-round prompt lists the `routing.json` skills for the files in the fix list and requires "Skills applied"; each regression test needs "red before fix" evidence (test name + failing assertion) | `prompts.md` | SPEC-01 fix round 2 and SPEC-05 fix round 3 skipped skills; 1 of 4 regression tests proven red | applied (87019f2) |
| 7 | Start a dependent group as soon as its prerequisite tasks are committed when the plan says so (e.g. G2 after T1) | `SKILL.md` R1 | SPEC-05: G2 waited for the whole G1 (287 s) | applied (87019f2) |
| 8 | Keep `## Run state`, `## Review round N` and the implementation logs in a sibling `<plan>.run.md` | `review-rounds.md`, `SKILL.md` | implementers re-read the growing plan: G2/G3 9.2–9.5 M each (SPEC-04) | applied (retro-8-17 commit) |
| 17 | Architecture-reviewer only in round 1; in re-review rounds start it only when the fix round added or changed imports | `SKILL.md` R2 | 0 findings in all rounds of SPEC-01 (4), SPEC-04 (3), SPEC-05 (3); ~0.3–0.4 M per run (SPEC-01 retro, not in its proposal list) | applied (retro-8-17 commit) |

## B. Agents — `.claude/agents/*.md`, skills

| # | Proposal | Target | Evidence | Status |
|---|---|---|---|---|
| 9 | Planner fixes in the plan: timeout / pagination / cancellation design for external I/O, and a clock seam (injected `now()` / fake timers) as a task for time-dependent ACs | `implementation-planner.md` | SPEC-04: octokit deadline oscillation R2-1 → R3-1; AC-34 partial | applied (b596312; gap closed in the "retro gaps" commit) |
| 10 | Planner: for optimistic UI / concurrent saves pick the simplest strategy up front (serialize per owner + refetch on failure); every spec edge case maps to a task or test | `implementation-planner.md` | SPEC-01: optimistic save took 3 iterations | applied (b596312) |
| 11 | Spec-creator: ask the user for a prototype / design link per screen (and check `docs/designs/`) before writing "no design exists"; list every visible element of each mockup and map it to an AC or non-goal; cross-check its own recommended answers; propose a split when AC > 15 | `spec-creator.md` | SPEC-05 missed the N6 prototype (6 visual diffs); SPEC-01 missed the footer (AC-22) | applied (b596312) |
| 12 | Every form backed by a query defines loading and error states and cannot submit before the data loaded | `.claude/skills/ux-states-a11y/SKILL.md`, `implementer.md` | SPEC-01: Settings Save overwrote the budget while loading | applied (b596312) |

## C. `/pr-self-review` — `.claude/skills/pr-self-review/`

| # | Proposal | Target | Evidence | Status |
|---|---|---|---|---|
| 13 ★ | Add `workflow-retro` to `notReviewSkills` | `routing.json` | warning on every collect | applied (736a93b) |
| 14 | Project overrides for recurring false positives: `s.*` style objects, AC-named tests beyond "1–3 per component", index in keys of static sorted lists | the two skill files or `.pr-self-review-ignore.json` (with reasons) | dozens of such majors in PR #13 / #14 bodies | applied (736a93b) |
| 15 | Haiku reviewers get the per-skill file list and a short rule summary in the prompt, so each does not re-read all references cold | `SKILL.md` step 3 | typescript-expert 1.16 M, security 1.1 M per review | applied (736a93b) |

## D. Scripts

| # | Proposal | Target | Evidence | Status |
|---|---|---|---|---|
| 16 ★ | When file args are given and vitest matched 0 tests, fail instead of passing (`--passWithNoTests`) | `scripts/agent-check.sh` | SPEC-01: several empty "green" it-runs | applied (ed1f7f8) |

## How to work on it

One branch (e.g. `chore/retro-proposals`), one commit per group A–D, then `/pr-self-review` and a PR.
These are agent/skill/script edits, not a product feature — no spec needed. After each item set its Status here.
