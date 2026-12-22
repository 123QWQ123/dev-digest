# L07 retro — Multi-Agent Review (A) + Export to CI (B)

Date: 2026-12-16 · specs: `specs/2026-12-16-multi-agent-review.md` (SPEC-08), `specs/2026-12-16-export-to-ci.md` (SPEC-09)
· plans + run logs: `docs/plans/2026-12-16-*.md`, `*.run.md` · branches `feat/multi-agent-review` (A),
`feat/export-to-ci` (B, rebased on A).

Sources: session log `20c5b969` via `.claude/skills/workflow-retro/scripts/session_usage.py` (tokens), agent
start/finish times from the same log, product LLM cost and duration from `agent_runs` / `ci_runs` and the
GitHub Actions run artifacts, diff stats from `git diff --numstat`. Nothing below is estimated unless it says so.

## 1. Workflow and wall-clock

Two features ran side by side, each in its own git worktree, DB and port pair
(A: `devdigest_review`, API 3001 / web 3000; B: `devdigest_ci`, API 3011 / web 3010).

| Phase (UTC) | A — Multi-Agent Review | B — Export to CI |
|---|---|---|
| Spec (spec-creator ‖, + 7 researchers) | 10:38 → 11:02 (25 min) | 10:38 → 11:03 (25 min) |
| Plan (implementation-planner ‖) | 11:02 → 11:13 (11 min) | 11:03 → 11:13 (10 min) |
| Implement | T1 contracts 1 min → G1 server ‖ G2 client 3.4 / 2.4 min → G3 client 2.8 min | G1 server 5.7 min → G2 client 2.5 min → G3 wizard 2.9 min |
| Architecture review | 0.8 min · 0 critical / 0 major | 1.3 min · 0 critical / 0 major / 1 minor |
| Plan-verifier | 2.4 min · 0 not met | 2.7 min (rerun after usage limit) · 0 not met of 62 items |
| Fix rounds | 2 (round 1 review minors; round 2 grouping threshold after demo) | 2 (round 1 review minors; round 2 live CI demo) |

- **Spec start → both features implemented and reviewed: 52 min** (10:38 → 11:30).
- Then a usage-limit pause (≈ 2 h 15 min) and a break.
- Then the demos, the live CI demo, fixes and the rebase: 17:45 → 22:00. Most of that time was interactive CI setup: the PAT permission, the repository secret, the ruleset.
- Total review time (arch + verifier): A 3.2 min, B 4.0 min.

## 2. Tokens (Claude Code, the build itself)

| Agent group | Model | Runs | Cache read | Cache write | Output |
|---|---|---|---|---|---|
| main session (orchestration, demos, rebase) | opus-5-5 | 1 | 23 476 302 | 548 012 | 103 153 |
| spec-creator A + B | opus-5-5 | 2 | 10 892 852 | 866 269 | 109 707 |
| implementation-planner A + B | opus-5-5 | 2 | 12 922 120 | 415 215 | 119 909 |
| implementer (7 group runs + 3 fix rounds) | sonnet-5-5 | 10 | 11 468 749 | 774 125 | 154 063 |
| researcher | sonnet-5-5 | 8 | 1 663 632 | 311 378 | 51 470 |
| architecture-reviewer | sonnet-5-5 | 2 | 443 566 | 81 762 | 8 047 |
| plan-verifier | sonnet-5-5 | 3 | 1 574 777 | 265 193 | 26 374 |
| **Total** | | **28** | **62 441 998** | **3 261 954** | **572 723** |

- Input tokens (uncached) were 1 290 in total.
- Cache efficiency was 95 %.
- By model, counting all token kinds: Opus 49.5 M (75 %), Sonnet 16.8 M (25 %).
- Money for the Claude Code tokens is not computed here, because prices change. The numbers above are the source.

## 3. Product runtime cost — "1 vs 3 agents"

Same PR (#12, `GET /repos/:id/stats` route), same model (`deepseek/deepseek-v4-flash` via OpenRouter):

| | 1 agent (Security, 3 earlier runs) | 3 agents in parallel (Security ‖ Performance ‖ Reliability, multi-run `c9808569`) |
|---|---|---|
| Wall-clock | 13.4 – 25.1 s (avg 20.1 s) | **32.3 s** (slowest agent; sequential would be 64.2 s) |
| Cost | $0.00034 – $0.00056 (avg $0.00047) | **$0.00208** (sum of 3) |
| Tokens in / out | 4 152 / 1 930 – 3 146 | 13 795 / 6 941 |
| Findings | 1 – 2 | **6** → 5 groups after grouping |
| Agreement | — | 1 group with 2 agents (Performance + Reliability, both CRITICAL, `routes.ts:38-45`) |

- 3 agents cost ≈ 4.4× one agent and take ≈ 1.6× its wall-clock (parallel fan-out, not 3×).
- They found 3× more distinct issues. The security-only agent never reported the unbounded query that two other agents independently flagged as CRITICAL.
- Grouping (same file + overlapping lines + ≥ 2 shared title words, or ≥ 1 shared word and overlap ≥ 0.5) merged that pair.
- It kept the overlapping but different Reliability findings apart. The threshold was tightened from 1 to 2 shared words after the demo.

### CI (B, demo repo, GitHub Actions)

| Run | `ci_fail_on` | Findings | Gate | Check | Duration | Cost |
|---|---|---|---|---|---|---|
| 1 (`17534b3`) | critical | 2 WARNING | not triggered | green | 31.7 s | $0.00070 |
| 2 (`4f3d2f0`) | warning | 3 WARNING | triggered | **red, PR BLOCKED by ruleset** | 31.8 s | $0.00068 |

- Both runs were ingested into CI Runs by `POST /ci/refresh` (pull-based; the API stays on 127.0.0.1).

## 3a. L06 evals on the L07 agents (PDF p.32, 2026-12-18)

`cd server && pnpm verify:l06` (no model): 7 files, **142 tests passed**.

Product eval runs (Eval Pipeline, `trials: 5`, scoring by file + line overlap, no LLM judge), each agent on its own
model `deepseek/deepseek-v4-flash`, the three runs in parallel. Run ids: Security `5882d20c`, Performance `8658c342`,
Reliability `790f70de`.

| Agent | Cases | Recall | Precision | Grounding | Passed (mean of 5) | Cost | Wall-clock |
|---|---|---|---|---|---|---|---|
| Security Reviewer | 9 (5 must_find, 4 must_not_flag) | 0.80 | 0.77 | 1.00 | 6.8 / 9 | $0.0731 | 2 m 13 s |
| Performance Reviewer | 3 (2 / 1) | 1.00 | 1.00 | 1.00 | 3 / 3 | $0.0051 | 6 m 02 s |
| Reliability Reviewer | 3 (2 / 1) | 0.90 | 0.63 | 0.93 | 1.8 / 3 | $0.0056 | 7 m 04 s |

Total $0.084 (estimate was $0.10–0.20).

Per case (passes out of 5):
- Security: secrets, path traversal, SQL injection, SSRF 5/5; zip-bomb guard (840 KB diff) **0/5**; must_not_flag
  "Missing authorization check on GET /repos/:id/stats" **0/5** (the agent keeps flagging it — the case label is
  questionable: a missing auth check is a real finding unless the API is local-only by design), "route queries the DB"
  4/5, the other two 5/5.
- Performance: unbounded query, N+1, paginated query (must_not_flag) — all 5/5.
- Reliability: unbounded retry without timeout 5/5, fire-and-forget promise 4/5, "bounded retry with timeout and
  backoff" (must_not_flag) **0/5**. Its findings there are partly fair: the case code retries on non-retryable 4xx
  responses and its catch neither logs nor maps the error. The case was written for this run and was not clean — fixed
  and re-run below.

**Reliability re-run after fixing the case** (run `1682ca66`, `trials: 5`, $0.0014, 21 s): the must_not_flag case
was replaced by "Bounded retry: 5xx/network only, timeout, backoff, logged" (4xx not retried, catch logs, final error
mapped, no sleep after the last attempt) → **5/5**. In the same run "fire-and-forget promise" dropped from 4/5 to
**0/5** (zero findings, no errors), so recall 0.50, precision 1.00. No response cache exists in the eval pipeline and
reviews run at `temperature: 0`, so the 5 trials of one run are nearly identical; the swing between runs is
provider-side (OpenRouter routing). Read: one hand-written case on deepseek-v4-flash is not stable across runs —
`trials` inside one run does not measure that; compare across separate runs.

Caveat: the Performance and Reliability cases (3 each) were written by hand for this run (hunk-only, Case Editor), not
taken from reviewed findings — the dev DB had no findings of those agents. They show the agents work on obvious
defects; they are too few to compare agents.

## 4. Code changes (against the base branch, not `main`)

| | A vs spec commit `a511303` | B vs A (`95775c2`) |
|---|---|---|
| Total | 106 files, +6 607 / −349 | 65 files, +7 545 / −32 |
| of which drizzle snapshot (generated JSON) | +4 854 | +4 993 |
| **hand-written** | **+1 753 / −349** | **+2 552 / −32** |
| server | 11 files +523 / −62 (`reviews/multi-run.ts` grouping, `multi-run.repo.ts`, `service.ts` fan-out) | 20 files +1 122 / −25 (`ci/service.ts` install + ingest, `ci/repository.ts`, octokit Actions methods, `ci/domain/*` manifest/workflow/verdict) |
| client | 78 files +992 / −166 (Multi-Agent Review page: configure, columns/tabs, disagreements; agent picker on the PR page; shared trace drawer) | 35 files +1 093 / −2 (CI Runs page, agent CI tab, 4-step Export wizard) |
| shared contracts (2 copies) | 8 files +94 / −76 | 4 files +200 |
| messages | +85 / −8 | +73 / −4 |
| migration SQL | 4 lines (`agent_runs.multi_run_id`, `agent_name`) | 14 lines (`ci_runs` / `ci_installations` columns) |
| tests | +6 / −35 (existing tests adapted to the shared `ReviewRow`; no new tests — L07 exception) | none (L07 exception) |
| plans / run logs | +49 | +50 |

- Most of the "+N lines" is the generated drizzle snapshot: 73 % of A, 66 % of B.
- Client A has many files because of the house component layout: one folder per component with `index.ts`, `styles.ts`, `constants.ts`.

## 5. Conflicts and re-runs

- **Rebase B onto A.**
  - 3 files conflicted, exactly the ones predicted: `_journal.json`, `0027_snapshot.json` and `vendor/ui/nav.ts`. `lib/hooks/keys.ts` and `modules/index.ts` auto-merged.
  - Both migrations had index 0027. B's was regenerated as `0028_dapper_shiva` with identical SQL, inside B's server commit.
  - B's dev DB was reconciled by hand (A's SQL applied, the drizzle journal rows fixed).
  - Checks after the rebase: server full 768 passed, client 423 passed, arch clean, shared in sync.
- **Re-runs.**
  - B plan-verifier: 1, stopped by the usage limit.
  - Fix rounds: 4 in total (2 per feature). No regressions from fixes.
  - GitHub Actions: 2 review runs plus 2 install-PR checks.
- **Live demo found 4 issues.**
  - 1 was fixed: the install error named the PR step even when the commit failed.
  - 2 were spec'd behaviour: `pr_title` is empty for a PR not imported into DevDigest (AC-36), and the artifact `version` is the runner version.
  - 1 was a setup step: the first install got a 403 until the PAT got the Workflows permission.

## 6. What went well / what was hard

- **Went well:**
  - Spec ‖ spec and plan ‖ plan in two worktrees, with no cross-talk.
  - Contracts first (A T1), then server ‖ client: implementation of both features took ≈ 12 min (11:17 → 11:29).
  - Arch reviews were cheap: 0.5 M tokens together.
  - Expected rebase conflicts were listed before the rebase and held exactly.
  - The live CI demo proved AC-46 (red required check blocks merge) and AC-52 (ingest) end to end.
- **Hard:**
  - The orchestrating main session and spec/plan agents ran on Opus: 75 % of all tokens.
  - The orchestration was manual (`/run-plan` is user-only), so the main context kept growing until compaction.
  - The `agent-guard` hook blocks implementers from `db:migrate` and from writing into a sibling worktree (a false positive), so these steps needed the user's OK in the main session.
  - CI setup is interactive: PAT Workflows permission, the repository secret, the ruleset. It cannot be automated from the studio by design.
  - The model downgraded a hardcoded key labelled "demo" to WARNING, so the first gate stayed green.

## 7. Theoretical token savings (estimates, marked as such)

1. **Run the orchestrator on Sonnet.**
   - The main session was 24.1 M Opus tokens. The same work on Sonnet would move ≈ 24 M tokens to the cheaper model, about half of all Opus tokens.
   - Risk: weaker judgement during demos. Keep Opus for spec-creator only.
2. **One planner for both features.**
   - The two planners re-read much of the same code: 12.9 M cache read together.
   - A shared "codebase facts" brief from the researchers, passed into both prompts, could save an estimated 25–35 % of planner reads (≈ 3–4 M).
3. **Shorter plans for implementers.**
   - Implementers read the full plan: B G1 alone used 3.5 M cache read.
   - Passing only the group's tasks plus the contracts section is an estimated −20 % of implementer tokens (≈ 2.4 M).
4. **Skip the re-review when a fix round adds no imports.**
   - A plan-verifier rerun costs ≈ 1 M tokens.
   - Re-run only the changed ACs (`test -t "AC-n"`-style scoping) for small fix rounds.
