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

## 2026-12-10 · SDD SPEC-04 PR Brief (spec-creator → planner → cross-model review → /run-plan → /pr-self-review) · sessions ac6154b4 + 6c1602bc
| Metric | Value |
|---|---|
| Agent runs | 33: spec-creator ×1 ‖ researcher ×3 (one wave) · web-fetch ×1 · implementation-planner ×1 · implementer ×7 (G1 → G2 ‖ G3, 3 fix rounds, 1 verify-gap) · architecture-reviewer ×3 · /code-review ×3 · plan-verifier ×2 · PRSR general-purpose/Haiku ×11 · cross-model plan review outside Claude (GPT via Copilot CLI, 37.63 Copilot credits, not in logs) |
| Tokens (input / cache write / cache read / output) | 1 502 / 4 124 291 / 68 436 153 / 679 390 (≈ 73.2 M) · spec+plan session 22.0 M · run-plan+PRSR session 51.2 M · source: deep logs |
| By model | opus-5-5 40.2 M (main 8.3 M + 14.7 M, planner 7.3 M, spec-creator 5.6 M, /code-review 4.3 M) · sonnet-5-5 25.8 M (G2 9.5 M, G3 9.2 M, fix rounds + verify-gap 3.7 M) · haiku-5-5 7.3 M (PRSR) |
| Cache efficiency | 94 % (spec+plan 91 %, run-plan 96 %) |
| Duration | run-plan ≈ 54 min (08:59–09:53) + PRSR ≈ 4 min; spec/plan phase spans ~12 h wall incl. waiting for answers |
| Review rounds · findings | 3 (limit 2 + 1 by user) · 22: fixed 14 / won't fix 3 / deferred 5 / regressions from fixes 1 (octokit deadline R2-1 → R3-1) · cross-model: 16 (6 high, 9 medium, 1 low) folded into spec rev 3 + plan rev 2 before code |
| AC coverage | 48/49 (AC-34 partial: 60 s window reset not asserted, no clock seam) |

- Went well: cross-model review before code caught 6 high design gaps (8 000-token cap, wrong head SHA, 100-file page limit, patchless files, raw model text leak, 409 dead end) that in-run reviews would have paid for in fix rounds; G2 ‖ G3 in parallel after G1 contracts (both started 09:01:31, no conflicts); arch-review 0 findings at ~0.42 M total; orchestrator caught the AC-47 leak through `app.ts`'s error handler from an implementer note.
- Hard: orchestration and /code-review again on Opus (18.97 M in the run-plan session — third run in a row despite the run-plan "Cost" note); G2/G3 implementers 9.2–9.5 M each, mostly cache read of the growing plan + package context; fix rounds oscillated on GitHub pagination timeouts (one deadline too short → no overall cap) because the plan left the timeout/cancel design open; R1-2 (two SHA sources for "stale") closed as won't fix, and in the next run (SPEC-05) cost 3 review rounds of in-place fixes before being reverted; AC-34 shipped partial because the plan accepted "no clock seam".
- Proposals (status: proposed):
  1) run-plan R0 preflight: when the session model is Opus, ask before starting (offer `/model sonnet`) instead of a note → `.claude/skills/run-plan/SKILL.md` (repeat of 2026-12-09 #1, still unapplied; ~19 M Opus here).
  2) implementation-planner: for external I/O with timeouts, pagination or retries, fix the design in the plan (per-request abort + overall deadline + what happens on expiry) → `.claude/agents/implementation-planner.md` (removes the R2-1 → R3-1 oscillation).
  3) implementation-planner: an AC whose test needs time control names the clock seam (injected `now()` / fake timers) as a task, not a fallback → `.claude/agents/implementation-planner.md` (AC-34 partial).
  4) run-plan triage: a won't-fix / pre-existing data-consistency finding (SHA sources, races) goes to a follow-up spec, and is never fixed inside another feature's run → `.claude/skills/run-plan/references/review-rounds.md` (R1-2 → SPEC-05 R1-3/R2-4/R3 churn).
  5) Keep `## Run state` / `## Review round N` / implementation logs in a sibling `<plan>.run.md` → run-plan review-rounds.md (repeat of 2026-12-09 #7; G2/G3 9.2–9.5 M).
  6) PRSR: add project overrides for recurring false positives (index in keys of static sorted lists, "1–3 tests per component" vs AC-named tests, `s.*` style objects) → `.claude/skills/pr-self-review/references/` (56 remaining findings in PR #13, many of these kinds).

## 2026-12-10 · /run-plan SPEC-05 Project Context reader (multi-agent, G1 server → G2 client) · session 8ba894bf
| Metric | Value |
|---|---|
| Agent runs | 15: implementer ×6 (G1, G2, 4 fix rounds) · architecture-reviewer ×3 · /code-review ×4 · plan-verifier ×1 · web-fetch ×1 (post-run prototype check) · G1 → G2 sequential; arch ‖ /code-review each round; plan-verifier ‖ last /code-review |
| Tokens (input / cache write / cache read / output) | 742 / 1 478 565 / 38 500 682 / 299 522 (≈ 40.3 M) · source: deep logs (main includes post-run work: prototype + homework check, retros) |
| By model | opus-5-5 27.1 M (main 16.4 M, /code-review 10.7 M — round 1 alone 8.0 M) · sonnet-5-5 13.2 M (G1 4.5 M, G2 4.8 M, fix rounds 3.1 M, plan-verifier 0.49 M, arch 0.29 M) · haiku-5-5 0.01 M |
| Cache efficiency | 96 % |
| Duration | run-plan ≈ 77 min (20:36–21:53) incl. ~30 min waiting on user decisions at gates |
| Review rounds · findings | 4 (limit 2, extended twice; one stop for no convergence) · 27: fixed 16 net (18 incl. R1-3/R2-4, later reverted) / closed by revert 2 / not a bug 1 / deferred 6 / regressions from fixes 5 (R1-3→R2-4→R3-2/3, R2-2→R3-4→R4-1, R1-6→R4-4, R2-5→R3-6) |
| AC coverage | 23/23 (plan-verifier, before fix round 4) |

- Went well: both groups green on first check (server 467, client 335 tests); implementers used package-relative test paths (INSIGHTS entry worked, no vacuous greens); arch-review 0 findings in 3 rounds at ~0.29 M; orchestrator verified R2-3 as a false positive from `resilience.ts` instead of fixing it; the no-convergence stop + revert ended the head_sha churn.
- Hard: round-1 /code-review ran on the whole branch vs main (incl. the SPEC-04 commits) — 8.0 M Opus and 4 of 6 findings in SPEC-04 code; fixing pre-existing concurrency code in-run produced all 5 fix regressions and 2 extra rounds; orchestration on Opus a 4th time (27.1 M Opus); G2 waited for the whole G1 (287 s) though the plan allowed it after T1; fix round 3 implementer applied no skills; the page's design prototype (N6) was never given to spec-creator ("no design exists"), found only after the run — 6 visual differences.
- Proposals (status: proposed):
  1) Round-1 /code-review scope = `<run start>..HEAD` (record the HEAD at R0 as `Run start` in Run state), not branch vs main → `.claude/skills/run-plan/SKILL.md` R2 + `references/prompts.md` (≈ −6 M Opus here, and no foreign findings).
  2) Triage: pre-existing findings and concurrency/consistency fixes outside the plan's ACs → Follow-ups / own spec, never a fix round; a second regression in the same area stops the run → `references/review-rounds.md` (repeat of the SPEC-04 #4, now with 5 regressions as evidence).
  3) run-plan R0: hard check for the Opus session model (ask, offer `/model sonnet`) → `SKILL.md` (4th run; repeat).
  4) run-plan R1: start a dependent group once its prerequisite tasks are committed when the plan says so (G2 after T1) → `SKILL.md` R1 (~4–5 min wall).
  5) spec-creator: before writing "no design exists", ask the user for a prototype / design link for each screen and check `docs/designs/` → `.claude/agents/spec-creator.md` (N6 prototype missed).
  6) Fix-round prompt for concurrency items: require the invariant, the timeout/cancel behaviour and a fake-timer test before the fix → `references/prompts.md` (R2-2 → R3-4 → R4-1 chain).
  7) Fix-round prompt: list the routing.json skills for the files in the fix list and require "Skills applied" → `references/prompts.md` (repeat of 2026-12-09 #3; fix round 3 skipped them).

## 2026-12-16 – 2026-12-17 · L07 Multi-Agent Review (SPEC-08) ‖ Export to CI (SPEC-09) in two worktrees, manual run-plan + PRSR + demo video · session 20c5b969
| Metric | Value |
|---|---|
| Agent runs | 50: spec-creator ×2 ‖ researcher ×8 (one wave) · implementation-planner ×2 ‖ · implementer ×10 (A: T1 → G1 ‖ G2 → G3; B: G1 → G2 → G3; 2 fix rounds each) · architecture-reviewer ×2 · plan-verifier ×3 (B rerun after usage limit) · PRSR general-purpose/Haiku ×23 (A 10, B 9, B re-review 4) · parallel: A ‖ B through spec, plan and implementation |
| Tokens (input / cache write / cache read / output) | 2 272 / 5 513 608 / 115 640 421 / 980 733 (≈ 122.1 M) · source: deep logs (main session includes demos, CI setup, rebase, PRSR, PRs, fix PR #28 and the video recording) |
| By model | opus-5-5 93.4 M (main 68.1 M, planner A 8.1 M, spec B 7.7 M, planner B 5.3 M, spec A 4.2 M) · sonnet-5-5 16.8 M (implementers 12.0 M, B G1 alone 3.7 M; plan-verifier 1.9 M; researchers 1.9 M; arch 0.5 M) · haiku-5-5 11.9 M (PRSR) |
| Cache efficiency | 95 % |
| Duration | spec start → both features implemented and arch-reviewed 52 min (10:38–11:30) · then usage-limit pause ≈ 2 h 15 min · demos, live CI, rebase, PRSR, PRs #26/#27 17:45–22:30 · video + fix PR #28 next morning ≈ 1 h 30 min |
| Review rounds · findings | 2 fix rounds per feature · arch: 0 crit / 0 major (B 1 minor) · PRSR A PASS 0/11/4 · PRSR B run 1 PASS 0/27/9 → 3 real defects fixed (zip bomb, int4 overflow, wizard focus), run 2 PASS 0/26/14 (1 false-positive critical downgraded after reading fflate) · regressions from fixes 0 · escaped to main: 3 (found while recording the video → PR #28) |
| AC coverage | plan-verifier: 0 not met for A and B (B 62 items) · but 2 shipped defects inside ACs: AC-27 page (both Multi-Agent Review routes 500 in RSC) and AC-19/AC-21 (reinstall on a stale `devdigest/ci` branch → empty PR) |

- Went well: A ‖ B in two worktrees with own DB + ports, zero cross-talk; contracts first then server ‖ client: both features implemented in ≈ 12 min; predicted rebase conflicts held exactly; PRSR on Haiku found 3 real B defects for 11.9 M total, and the per-(skill, blob) cache made re-review cheap (13 pairs); the critical from the security reviewer was verified against the library source before acting; scripted video with burned captions done end to end by the agent (agent-browser record + ffmpeg overlays).
- Hard: Opus main session 68.1 M (56 % of all tokens) — orchestration, demos and recording in one session, 5th run on Opus; the `/multi-agent-review` 500 passed typecheck, 423 tests, arch, arch-review, plan-verifier, PRSR and CI browser flows, because nothing requested the new routes on a running server; the reinstall bug needed an existing-but-merged branch, a state no AC or demo covered until the video; the pr-gate hook judged the main checkout instead of the worktree → PR A opened with a user-approved bypass; PR #28 went in without PRSR (user's call); agent-guard blocked implementers from `db:migrate` on their own worktree DB.
- Proposals (status: proposed):
  1) Route smoke check: after client changes, request every new or changed `app/**/page.tsx` route on the dev server and fail on non-200 (new `routes` step in `scripts/agent-check.sh client`, or one e2e flow per new page) → `scripts/agent-check.sh` / `e2e/` (RSC 500 escaped 7 gates).
  2) Rehearse the demo script on the final branch code before `/pr-self-review`, not after merge → `.claude/skills/run-plan/SKILL.md` final step + CLAUDE.md SDD line (3 bugs found only while recording; cost a fix PR without PRSR).
  3) Spec edge-case checklist: an external resource with a fixed name (branch, file, PR title) may already exist in a stale state (merged, closed, diverged) — say what happens → `.claude/skills/sdd-spec/` review checklist (AC-21 covered only "open PR exists").
  4) run-plan R0: hard stop when the session model is Opus, offer `/model sonnet` → `.claude/skills/run-plan/SKILL.md` (repeat, 5th run; 68.1 M Opus here).
  5) agent-guard: allow `db:migrate` for an implementer when `DATABASE_URL` points at the worktree's own DB → `.claude/hooks/` agent-guard (every migration needed a main-session hop + user OK).
  6) Push and PR the pr-gate fix (`cd17c4f`, branch `chore/precompact-hook`, with its 9-case self-test) → `.claude/hooks/pr-gate.sh` (PR A needed a bypass because of it).
