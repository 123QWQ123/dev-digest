# Run: Agent Performance and usage stats
Plan: docs/plans/2026-12-24-agent-performance.md · Spec: specs/2026-12-24-agent-performance.md

## Run state
- Commit policy: per group and fix round (never push)
- Session model: Sonnet 5.6 (rev 3 part; rounds 1–3 ran on Opus by the user's choice)
- Base: 534b16727aa7aee1c4a266a5c79a33c333b3a47d
- Run start: e3afa77e581a9dda063a8d6666b68233d10d0118
- Phase: done (rev 3 + rev 4); waits for /pr-self-review
- Rev 4 run start: 0fbba83 (review scope of rev 4 = 0fbba83..HEAD; arch review skipped by the user; review rounds continue at 8; fix rounds: max 2)
- Round 5 start: 0fe1ff4
- Rev 3 run start: e2532c8 (review scope of rev 3 = e2532c8..HEAD; review rounds continue at 5; fix rounds: max 2)
- Round: 3 (max 2 + 1 allowed by the user)
- Round 3 start: 65ad41b
- User decisions after plan-verifier: details from the video / design go into SPEC-10 (run pauses after round 3: spec-creator → implementation-planner → `/run-plan --resume`); SPEC-10 stays `approved` until all homework and lab work is finished; doc-writer runs at R7, after those additions
- Round 2 scope: f4719e0..398e040
- Round 2 start: 398e040
- Round 1 start: f4719e08daefc0471601cb53b892efd4af45d019
- Groups: G1 ✅ 05802d0 (T1–T5), 8cbc95e (T6; T6b skipped) · G2 ✅ 784ea12 (T7–T9) · G3 ✅ f4719e0 (T10–T12)
- Not part of this run: .claude/launch.json (untracked, never commit)

## Handoff (2026-12-24, for the next chat)
Done: rev 2 of the spec, T1–T12, three fix rounds, 27/27 ACs met at 7794cb3. Nothing is pushed.
SPEC-10 rev 3 is `draft`: text finished, no open question, **the user has not approved it yet**.

Not committed: `specs/2026-12-24-agent-performance.md`, `specs/README.md`, `client/INSIGHTS.md`, `server/INSIGHTS.md`, this file.
Never commit `.claude/launch.json`.

Next steps:
1. Ask the user to approve rev 3. On yes: status `approved (rev 3)` in the spec and in `specs/README.md`, commit the files above.
2. `implementation-planner`: revision 3 of the plan, only new tasks (T13 …) for AC-28 – AC-34; T1–T12 stay as done. The user approves it.
3. `/run-plan docs/plans/2026-12-24-agent-performance.md --resume`: only the new tasks, with a new round budget; review scope from 7794cb3.
4. plan-verifier for all 34 ACs, browser check, then doc-writer (the user wants it, after these additions).
5. The user runs `/pr-self-review`; PR to `main` only after it. SPEC-10 is NOT set to `implemented` until all L08 homework and lab work is finished.

Input for the planner:
- `SkillStats` has only `window_days`, no period start (AC-28); ring colours go by position, 7 in turn (`CostPanel.tsx`), agents without known cost have no part (AC-33).
- AC-34 changes existing tests that expect 12-hour time: agent `StatsTab.test.tsx`, `components/stats/helpers.test.ts`; the tooltip in `AgentPerformanceView.test.tsx`.
- `Donut` is in `client/src/vendor/ui/charts/`, shared with the skill tab; the trace drawer keeps its time format.
- A Verify line with `pnpm exec` is blocked for the implementer: make it a step of the main session.
Browser check: `pnpm dev` in `server` and `client`, no migrate or seed, never press Sync CI. The user allowed it for the last check; ask again.

## Implementation log
<!-- group implementers append T<n> lines here -->
- T1 ✅ 2026-12-24 09:24 — files: server/src/vendor/shared/contracts/{knowledge,observability,productionize}.ts, client/src/vendor/shared (synced), server/test/contracts.test.ts, client skill StatsTab.test.tsx (fixtures); verify: agent-check shared → pass, server test test/contracts.test.ts → pass (24), client typecheck → pass
- T2 ✅ 2026-12-24 09:27 — files: server/src/modules/agents/{domain/stats.ts,constants.ts,helpers.ts}, server/test/agent-stats-domain.test.ts; verify: server test test/agent-stats-domain.test.ts → pass (18)
- T3 ✅ 2026-12-24 09:28 — files: server/src/modules/agents/repository/stats.repo.ts, server/test/agent-performance.it.test.ts; verify: server test test/agent-performance.it.test.ts → pass (1)
- T5 ✅ 2026-12-24 09:27 — files: server/src/modules/skills/{routes,service,helpers}.ts, server/test/skills.it.test.ts; verify: server test test/skills.it.test.ts → pass (10)
- T4 ✅ 2026-12-24 09:29 — files: server/src/modules/agents/{stats-service,compose,routes,service,repository}.ts, server/README.md, server/test/agent-performance.it.test.ts; verify: agent-check server → pass (typecheck, 668 unit, arch), skills.it → pass (10), agent-performance.it → pass (18). T5 was coded before T4's final verify (typecheck needs both)
- T6 ⚠️ 2026-12-24 09:30 — files: server/scripts/agent-performance-bench.ts; verify: NOT RUN. The plan's verify command (tsx through pnpm) is blocked for the implementer by the agent-guard hook; no other route was tried. Median / maximum: not measured. The script type-checks. To be run by the main session from `server/`: the Verify line of T6 in the plan
- T6b ⛔ 2026-12-24 09:30 — not decided: depends on the T6 numbers (only if the maximum is over 500 ms); no schema or migration change made
- G1 final checks 2026-12-24 09:30 — agent-check server → pass (typecheck, 668 unit, arch); agent-performance.it + skills.it → pass (28); shared → in sync; client typecheck → pass

- T6 measured by the main session with the user's permission, 2026-12-24 (own container, 10 000 runs, 50 000 findings, 6 agents):
  warm-up 69.2 ms; calls (ms) 22.7, 19.5, 18.6, 17.9, 17.4, 18.2, 18.1, 18.9, 17.9, 18.5; median 18.3 ms, maximum 22.7 ms (target 500 ms) → pass
- T6b skipped (T6 within target)
- T7 ✅ 2026-12-24 09:34 — files: client/src/lib/hooks/{keys,agents,skills,ci,reviews,index}.ts, keys.test.ts, ci.test.tsx (new), both Stats tabs (pass period "30"); verify: client test ci.test.tsx + keys.test.ts → pass (9), client typecheck → pass
- T8 ✅ 2026-12-24 09:35 — files: client/src/components/stats/{period.ts,useStatsPeriod.ts,PeriodPicker.tsx,AcceptRate.tsx,TotalCost.tsx,SyncCiButton.tsx} + 3 test files (new), {CategoryDonut,StatTile}.tsx, helpers.ts(+test), index.ts, styles.ts, messages/en/stats.json, lib/github-urls.ts (safeHttpUrl), ci/CiRunsTable/{helpers.ts,CiRunsTable.tsx}, agent StatsTab (formatLatency import; its helpers.ts + test deleted); verify: agent-check client → pass (typecheck, lint, 468 tests, arch)
- T9 ✅ 2026-12-24 09:37 — files: client/src/app/agent-performance/** (new: page, AgentPerformanceView + SummaryCards/RunLine, AgentTable/AgentRow, CostSplit/CostPanel, tests), vendor/ui/nav.ts, vendor/ui/charts/Donut.tsx (legend ellipsis + title), messages/en/agentPerformance.json, app-shell/helpers.ts(+test); verify: agent-check client → pass (typecheck, lint, tests, arch)
- G2 final checks 2026-12-24 09:37 — agent-check client → pass; shared copies in sync (not changed by G2)
- T10 ✅ 2026-12-24 09:41 — files: client agent StatsTab (+test, _components/{StatsTiles,StatsPanels,TopSkills,SeverityOverTime,RunHistory}), app/agents/[id]/page.tsx, messages/en/agents.json, formatIntervalBorder moved to components/stats/helpers.ts (+test; RunLine import); verify: client test StatsTab helpers.test → pass (127), client typecheck → pass
- T11 ✅ 2026-12-24 09:42 — files: client skill StatsTab (+test rewritten on real hooks, styles), SkillsView.tsx, messages/en/skills.json; verify: client test StatsTab SkillDetail AgentEditor → pass (38), agent-check client → pass
- T12 ✅ 2026-12-24 09:42 — files: client/README.md; verify: git diff --stat client/README.md → 15 insertions
- G3 final checks 2026-12-24 09:42 — agent-check client → pass (typecheck, lint, 514 tests, arch); shared not changed by G3

## Implementation log — fix round 1
- F1 (R1-1) ✅ 2026-12-24 10:03 — files: client/src/lib/hooks/{agents,keys}.ts, agents.test.tsx (new); 2 tests red before the fix; verify: client test related agents.ts keys.ts → pass (323)
- F2 (R1-5) ✅ 2026-12-24 10:03 — files: client app/agents/[id]/page.test.tsx, app/skills/_components/SkillsView/SkillsView.test.tsx (both new, no product change); green before any change; with the `period` lines removed for a moment all 3 fail, sources restored; verify: client test page.test SkillsView.test → pass (3)
- F3 (R1-6) ✅ 2026-12-24 10:03 — files: AgentPerformanceView.tsx, its styles.ts, AgentTable/{styles.ts,_components/AgentRow/AgentRow.tsx} (accent text + underline); not checked in a browser; verify: client test related both styles.ts → pass (16)
- Final check 2026-12-24 10:03 — agent-check client → pass (typecheck, lint, 519 tests, arch)

## Implementation log — fix round 2
- F1 (R2-2) ✅ 2026-12-24 — files: client/src/lib/hooks/agents.ts (stats invalidated only for a patch with `name`, only that agent), agents.test.tsx; 2 tests red before the fix; verify: client test related → pass (115)
- F2 (R2-3) ✅ 2026-12-24 — files: client app/agents/[id]/page.test.tsx (no product change); with `setTab` mutated for a moment to drop the query string the test fails, source restored; verify: client test page.test → pass (2)
- F3 (R2-4) ✅ 2026-12-24 — files: AgentTable/styles.ts (`view` reuses `link` of AgentPerformanceView/styles.ts, same values); verify: client test related → pass
- F4 (R2-5) ✅ 2026-12-24 — files: client/src/lib/hooks/agents.test.tsx (request count compared with the count after the initial load); verify: client test related → pass
- Final check 2026-12-24 — agent-check client → pass (typecheck, lint, 522 tests, arch)

## Implementation log — fix round 3
- F1 (R4-1) ✅ 2026-12-24 11:53 — files: client StatsTab/_components/StatsPanels/StatsPanels.tsx, messages/en/agents.json, StatsTab.test.tsx; red before fix; verify: client test related → pass (21)
- F2 (R4-2) ✅ 2026-12-24 11:53 — files: StatsTab.test.tsx (no product change); green at once; with `trend.length < 2` mutated for a moment to `< 1` it fails, source restored
- F3 (MISSING_MESSAGE) ✅ 2026-12-24 11:53 — files: client app/agents/[id]/page.test.tsx (`stats` messages); 0 MISSING_MESSAGE in page and StatsTab tests
- Final check 2026-12-24 11:53 — agent-check client → pass (typecheck, lint, 524 tests, arch); not checked in a browser

## Review round 1
architecture-reviewer: 0 findings. /code-review medium: 4 nits, no correctness bugs.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R1-1 | /code-review | minor | client/src/lib/hooks/agents.ts:105 | new | rename / delete does not invalidate `agent-stats`; checked: no component renders `agent_name` of the stats, so nothing stale is visible | fix (user) | closed (fix round 1) |
| R1-2 | /code-review | minor | server/src/modules/agents/domain/stats.ts:390 | new | severity chart counts CI findings, tiles are local-only; this is fixed decision 4 of the plan, and the tab footnote says so | plan decision 4 (user agreed) | closed, won't fix |
| R1-3 | /code-review | minor | server/src/modules/agents/repository/stats.repo.ts:226 | new | row `trend` uses local + CI runs, the average only local; this is fixed decision 9, and the page does not draw `trend` | plan decision 9 (user agreed) | closed, won't fix |
| R1-4 | /code-review | minor | server/scripts/agent-performance-bench.ts:9 | new | `.env` guard depends on import order; correct today, only a future static import would break it | defer (user) | follow-up |
| R1-5 | implementer report (G3) | minor | client/src/app/agents/[id]/page.tsx, SkillsView.tsx | new | no test that `period` is kept when another agent / skill / tab is chosen | fix (user) | closed (fix round 1) |
| R1-6 | manual browser check | minor | agent-performance: empty-state link, table "View" | new | links look like plain text, nothing shows they can be clicked | fix | closed (fix round 1) |
| R1-7 | manual browser check | minor | client app shell | pre-existing | at 320 px the fixed 264 px sidebar leaves no room for any page | defer | follow-up |

Manual browser check (dev database, reading only, Sync CI not pressed): 30 / 7 / 1 day on the page, numbers equal the API (36 runs, 2 of deleted
agents, line sum 36); empty state for 1 day; period, name link and trace by keyboard with a visible focus ring; `period` and other parameters kept;
trace drawer opens and returns focus; no console errors. Not seen with real data: CI rows, "Show more" (11 runs), "small sample", unknown cost.

## Review round 2
arch: skipped (no import changes in product files; only the three new test files have imports; `agent-check client arch` is green)
R1-6 checked in the browser in the dark and light themes.
/code-review medium: 5 nits, no correctness bugs.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R2-1 | /code-review | minor | client/src/lib/hooks/agents.ts:125 | pre-existing | deleting the agent that is open leaves its page, which reloads the deleted agent and shows an error (already so for `agent(id)`) | defer | follow-up |
| R2-2 | /code-review | minor | client/src/lib/hooks/agents.ts:110 | new | every agent update reloads the visible stats, not only a rename | fix (user) | closed (fix round 2) |
| R2-3 | /code-review | minor | client/src/app/agents/[id]/page.test.tsx:69 | new | no test that `period` is kept when the tab changes on the agent page (the code does keep it) | fix (user) | closed (fix round 2) |
| R2-4 | /code-review | minor | client/src/app/agent-performance/…/AgentTable/styles.ts:19 | new | the link style is defined twice | fix (user) | closed (fix round 2) |
| R2-5 | /code-review | minor | client/src/lib/hooks/agents.test.tsx:76 | new | the expected request count of the delete test is not explained | fix (user) | closed (fix round 2) |

## Review round 3 (check of fix round 2, 398e040..65ad41b)
architecture-reviewer: 0 findings (the `../../styles` import is allowed). /code-review medium: 3 items.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R3-1 | /code-review | major (as reported) | client/src/lib/hooks/agents.ts:126 | pre-existing | same as R2-1: deleting the open agent ends in an error view; the page already did so before this run, because `agent(id)` is removed and reloaded | duplicate of R2-1 | follow-up |
| R3-2 | /code-review | minor | client/src/lib/hooks/agents.test.tsx:79 | new | negative tests might pass vacuously; refuted: both were red before the fix (8 instead of 4, 2 instead of 1) | rejected | closed |
| R3-3 | /code-review | minor | …/AgentTable/styles.ts:20 | new | `satisfies` lost; refuted: it is on the shared `link` entry | rejected | closed |

## Plan verification 1 (65ad41b)
27/27 ACs met. server full 837 passed, client 522 passed, shared in sync. T6 numbers not re-measured by the verifier.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R4-1 | plan-verifier (S13) | minor | …/StatsTab/_components/StatsPanels/StatsPanels.tsx | new | the review score trend has no values as text (spec, Accessibility: every chart has the same numbers as text) | fix (user) | closed (fix round 3) |
| R4-2 | plan-verifier (T10.A) | minor | …/StatsTab/StatsTab.test.tsx | new | no test for the edge case "one run: no trend line" on the agent tab | fix (user) | closed (fix round 3) |
| R4-3 | plan-verifier (R31–R34) | spec | page and agent tab | – | video / design details in neither spec nor code: date range next to the period choice, sum in the centre of the rings, ring and caption on the accept rate card, agent icons | spec (user) | SPEC-10 rev 3 written (AC-28 – AC-34), not approved yet |

Re-check at 7794cb3: R4-1 and R4-2 met, client 524 passed.

Not an issue: T8.F / T10.F (files listed as "edit" that needed no change), TP1 (order of tests and code cannot be shown from group commits), S3 (AC-14 forbids the link).

## Review round 5 (rev 3, T13–T17, e2532c8..0fe1ff4)
architecture-reviewer: 0 findings. /code-review medium: 5 nits, no correctness bugs.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R5-1 | /code-review | minor | client/src/components/stats/PeriodPicker.tsx:34 | new | the range disappears while a new period loads and the row changes height | fix (user) | closed (fix round 5) |
| R5-2 | /code-review | minor | server/src/modules/skills/constants.ts:4 | new | second copy of the period start arithmetic (plan decision 11; the user chose to remove it) | fix (user) | closed (fix round 5) |
| R5-3 | /code-review | minor | server/src/modules/skills/service.ts:57 | new | `period_start` uses the app clock, the usage SQL the database clock | fix (user) | closed (fix round 5) |
| R5-4 | /code-review | minor | client/src/vendor/ui/charts/Donut.tsx:17 | new | the centre font size has no lower bound | fix (user) | closed (fix round 5) |
| R5-5 | /code-review | minor | …/CostSplit/_components/CostPanel/CostPanel.tsx:7 | new | alias import next to relative ones; refuted: lint forbids `../../../` (`client/eslint.config.mjs:32`) | rejected | closed |

## Review round 6 (check of fix round 5, 0fe1ff4..95bd8f2)
architecture-reviewer: 0 findings. /code-review medium: 4 items.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R6-1 | /code-review | minor | server/src/modules/skills/routes.ts:90 | – | unvalidated `period` gives 500; refuted: the route has `querystring: StatsPeriodQuery` (1 / 7 / 30, else 422, test `skills.it` AC-3) | rejected | closed |
| R6-2 | /code-review | minor | client/src/components/stats/period.ts:13 | new | an unknown day count would be labelled 30 days; unreachable, the server serves only 1 / 7 / 30 (R6-1) | rejected | closed |
| R6-3 | /code-review | minor | client/src/vendor/ui/charts/Donut.tsx:74 | new | a centre text of about 17 characters or more spills past the ring | defer (user) | follow-up |
| R6-4 | /code-review | minor | client/src/lib/hooks/agents.ts:39 | new | the placeholder function is new on every render | defer (user) | follow-up |

## Plan verification 2 (95bd8f2)
AC: 29 met, 0 not met; AC-1, 3, 4, 15, 18 "cannot verify" only because the verifier runs no Docker tests — the main session ran agent-performance.it + skills.it at 95bd8f2: 29 passed, so 34/34. server unit 681, client 573, shared in sync.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R7-1 | plan-verifier (S35) | minor | skill StatsTab.tsx:86 | new | the agent icons of the skill tab are not hidden from screen readers (spec, Accessibility rev 3) | fix | closed (fix round 7); re-checked with the rev 4 verification |
| R7-2 | plan-verifier (R14–R17) | spec | skill and agent tabs | – | video details in neither spec nor code: share in the skill tab category legend, zero-count categories, explanation line under "Most-used skills", caption under "Used by" | spec (user): add R14 + R15 as SPEC-10 rev 4; R16, R17 cut | open |

Not an issue: T8.F / T10.F / T17.F (files listed as "edit" that needed no change), S3 (AC-14 forbids the link of "Deleted agents"; the skill tab has no run list by spec), R1–R13 (cut by the spec).

## Review round 8 (rev 4, T18, 0fbba83..fb3407f)
architecture-reviewer: skipped by the user (one package, arch:check green). /code-review medium: 2 nits, no correctness bugs.

| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R8-1 | /code-review | minor | client/src/components/stats/helpers.ts:34 | new | duplicated category rows would not add up to the centre; unreachable: both queries group by category | rejected | closed |
| R8-2 | /code-review | minor | client/src/components/stats/CategoryDonut.tsx:16 | new | zero-value segments rely on Recharts drawing no sector; only checked in jsdom | browser check | closed: no sector for zero categories on either tab |

## Browser check (fb3407f, main session, 2026-12-24, allowed by the user)
`pnpm dev` of server and client on the dev database, reading only, Sync CI not pressed, headless agent-browser; both servers stopped after it.
Seen and correct: page numbers equal the API (30 days: 36 runs, $0.086, 17% of 6 decided, Security Reviewer 11 runs); range "30 / 7 days · <date> – now" and "1 day · Dec 23 13:43 – now";
totals in both cost rings and the category ring; accept rate ring and caption; agent icons in the colours of "Cost by agent", none for Deleted agents;
five category rows with share on both tabs, no sector for 0; 24-hour times in the run history, "View trace" names and the last run tooltip; dark and light themes;
1 day empty state; no focusable element inside a hidden drawing; no page errors.
Seen only at 900 px: the legend label "security" is cut ("sec…", full text in the tooltip) on both tabs; not at 1024, 1280 or 1440.
Not seen with real data: a 0% accept ring, CI runs, unknown cost, "small sample". The old numbers staying during a period switch were not checked by eye (tests cover it).

## Follow-ups
- R2-1 pre-existing: deleting the open agent leaves its page with an error; it should go to another agent or the list
- R1-4 minor: the bench's `.env` guard depends on import order (deferred by the user)
- R1-7 pre-existing: the app shell is not usable at 320 px (fixed sidebar)

- R6-3 minor: the ring centre text is not cut when longer than about 16 characters (deferred by the user)
- R6-4 minor: the stats placeholder function is rebuilt on every render (deferred by the user)

- Cosmetic: at about 900 px the category legend label "security" is cut on both Stats tabs (full text in the tooltip)

## Run summary
| Item | Value |
|---|---|
| Execution mode | rev 2: multi-agent (G1–G3) · rev 3 (T13–T17) and rev 4 (T18): single-agent |
| Agent runs (rev 3 + 4) | implementer ×4 (T13–T17, fix 5, fix 7, T18), architecture-reviewer ×2, /code-review ×3, plan-verifier ×2 (full + delta), implementation-planner ×2 (rev 3, rev 4), spec-creator ×1 (rev 4), doc-writer ×1 |
| Review rounds | rev 2: 1–4 · rev 3 / 4: 5, 6, 8, plus fix round 7 after verification |
| Findings (rev 3 + 4) | round 5: 4 fixed, 1 rejected · round 6: 2 rejected, 2 deferred · verification: 1 fixed (R7-1), R14 + R15 added as spec rev 4 · round 8: 1 rejected, 1 closed by the browser check |
| AC coverage | 36/36 (31 by plan-verifier; AC-1, 3, 4, 15, 18 by the Docker tests run in the main session, 29 passed at 95bd8f2) |
| Checks | server typecheck · 681 tests · arch ✅ · client typecheck · lint · 587 tests · arch ✅ · shared in sync ✅ · browser check ✅ |
| Commits (rev 3 + 4) | d86699f, e2532c8, 0fe1ff4, 95bd8f2, 97190b4, a66f7e4, 0fbba83, fb3407f, 192fae6, and the docs commit |
| For the PR body | T6 bench (10 000 runs, 50 000 findings): median 18.3 ms, maximum 22.7 ms (target 500 ms); follow-ups above |
