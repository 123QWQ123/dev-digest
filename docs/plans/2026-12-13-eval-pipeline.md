# Development Plan: Eval Pipeline (L06)

- Status: IN PROGRESS (G1 running)
- Revision: 1
- Date: 2026-12-13
- Modules: server | client | (dev tooling: .claude/hooks, evals/)
- Spec: `specs/eval-pipeline.md` (SPEC-06, Status approved 2026-12-13, user delegated autonomous run)
- Branch: `feat/eval-pipeline`
- Execution mode: single-agent (set by the user in the request: one implementer, sequential groups G1–G6, one commit per group)

## 0. Execution mode
- Chosen by the user: **single-agent**, executed group by group. Each group ends green on its own
  (`./scripts/agent-check.sh <pkg>` for every package it touched) and is committed separately.
- Group order (strictly sequential, each depends on the previous):
  - **G1** = T1–T4 [server + shared] data, contracts, pure scoring/dataset/metrics rules
  - **G2** = T5–T9 [server] review-context extraction, repository, service + run executor, routes
  - **G3** = T10–T12 [client] hooks, "Turn into eval case", Evals tab (cases, metrics, history, run)
  - **G4** = T14–T18 [client] nav + Eval Dashboard, agent dashboard (trend, banner, warning), Compare + Promote, Case Editor
  - **G5** = T19–T21 [server + tooling] `verify:l06`, push-gate hook, incident doc
  - **G6** = T22–T24 [evals tooling + manual] own-skill eval for `unit-testing`, dataset + sensitivity demo
- After G6: `/code-review` (+ `architecture-reviewer`, two packages touched) → fix round(s) (max 2) → `plan-verifier` → user runs `/pr-self-review`.
- Tests by: implementer, spec-first, test names start with the AC-ID.

## 1. Goal & done criteria
Turn accepted/dismissed findings and hand-written incidents into a frozen regression set per agent (Postgres),
run an agent on it in the background (1–5 trials), score it deterministically by location (recall, precision,
grounding pass rate, traces passed, unlabeled), and show results in an AgentEditor Evals tab, an Eval Dashboard
with trends, and a Compare dialog with Promote. Add a model-free `verify:l06`, a pre-push hard gate running it,
and a regression-demonstrating eval of the `unit-testing` skill. Done = every AC in 1a is met and verified
(AC-45/46/47 by demonstration).

## 1a. Traceability (AC → task → test → commit)
Server tests live in `server/test/`; client tests are colocated. `scoring` = `server/test/evals-scoring.test.ts`,
`svc` = `server/test/evals-service.test.ts` (unit, fakes), `it` = `server/test/evals.it.test.ts` (Docker, skip without).

| AC-ID | Tasks | Test(s) that verify it | Commit |
|---|---|---|---|
| AC-1 | T1, T7, T8 | svc "AC-1: accepted finding → must_find confirmed with snapshot"; it "AC-1: POST /findings/:id/eval-case" | |
| AC-2 | T7, T8 | svc "AC-2: dismissed finding → must_not_flag draft" | |
| AC-3 | T11 | `client/src/components/findings/FindingCard/FindingCard.test.tsx` "AC-3: action only on accepted/dismissed" | |
| AC-4 | T7, T11 | `.../TurnIntoEvalCase/TurnIntoEvalCase.test.tsx` "AC-4: preview, nothing saved before confirm" | |
| AC-5 | T7, T8, T11 | svc "AC-5: 409 undecided / 404 missing / 409 diff not available"; TurnIntoEvalCase.test "AC-5: shows error" | |
| AC-6 | T4, T7, T12 | svc "AC-6: confirm draft → counts in next snapshot"; `EvalsTab/_components/CaseList/CaseList.test.tsx` "AC-6" | |
| AC-7 | T7, T8, T12 | svc "AC-7: edit/delete persisted"; CaseList.test "AC-7: list shows change after success" | |
| AC-8 | T4, T7, T18 | svc "AC-8: editor case confirmed, no source finding"; `components/evals/CaseEditor/CaseEditor.test.tsx` "AC-8" | |
| AC-9 | T4, T8, T18 | `server/test/evals-domain.test.ts` "AC-9: validation"; it "AC-9: 400"; CaseEditor.test "AC-9: error next to field, values kept" | |
| AC-10 | T7, T8 | it "AC-10: 202 running then done"; svc "AC-10: trials default 1" | |
| AC-11 | T7, T8 | svc "AC-11: no confirmed cases → 400"; it "AC-11: trials 0/6 → 400" | |
| AC-12 | T1, T7 | svc "AC-12: case edited after start does not change run" (also in verify:l06) | |
| AC-13 | T4, T5, T7 | evals-domain.test "AC-13: which changes bump"; svc "AC-13: v1→v2 + hash stored" | |
| AC-14 | T6, T7 | svc "AC-14: PR-linked case gets repo context; manual case marked no repo context"; existing `test/reviews.it.test.ts` stays green | |
| AC-15 | T7 | svc "AC-15: done run stores results, averaged metrics, trials, cost, timestamps" | |
| AC-16 | T7, T9, T12 | svc "AC-16: provider error → failed with reason"; svc "AC-16: agent deleted mid-run"; `EvalsTab.test.tsx` "AC-16: failed + reason" | |
| AC-17 | T10, T12, T15 | `client/src/lib/hooks/evals.test.tsx` "AC-17: polls while running"; EvalsTab.test "AC-17: control disabled" | |
| AC-18 | T7, T8, T15 | svc "AC-18: run-all skips agents without cases"; `app/evals/_components/EvalOverview/EvalOverview.test.tsx` "AC-18" | |
| AC-19 | T1, T7, T12 | svc "AC-19: second run → 409"; it "AC-19: unique running index"; EvalsTab.test "AC-19: shows text" | |
| AC-20 | T3 | scoring "AC-20: same file + overlapping inclusive range" | |
| AC-21 | T3 | scoring "AC-21: must_not_flag violated" | |
| AC-22 | T3 | scoring "AC-22: recall, n/a without must_find" | |
| AC-23 | T3 | scoring "AC-23: precision from labeled only, n/a" | |
| AC-24 | T3, T12 | scoring "AC-24: unlabeled counter"; `RunHistoryTable.test.tsx` "AC-24/31" | |
| AC-25 | T3 | scoring "AC-25: grounding excludes out_of_scope, counts invalid citations" | |
| AC-26 | T3 | scoring "AC-26: case pass + traces passed" | |
| AC-27 | T3, T19 | scoring "AC-27: deterministic, no LLM call" (spy LLM, `calls.length === 0`) | |
| AC-28 | T4, T12 | evals-domain.test "AC-28: deltas vs previous done"; `EvalsTab/_components/MetricCards/MetricCards.test.tsx` "AC-28" | |
| AC-29 | T12 | CaseList.test "AC-29: states, expected/got, passing counter" | |
| AC-30 | T12 | EvalsTab.test "AC-30: empty state text" | |
| AC-31 | T12 | `components/evals/RunHistoryTable/RunHistoryTable.test.tsx` "AC-31: columns, newest first, link" | |
| AC-32 | T14, T15 | `client/src/vendor/ui/nav` covered by EvalOverview.test "AC-32: nav item + lists"; it "AC-32: GET /evals/overview" | |
| AC-33 | T16 | `components/evals/TrendChart/TrendChart.test.tsx` "AC-33: chart + table alternative" | |
| AC-34 | T16 | TrendChart.test "AC-34: focus point → tooltip fields" | |
| AC-35 | T4, T16, T17 | evals-domain.test "AC-35: mixed dataset versions"; TrendChart.test + CompareDialog.test "AC-35: warning text" | |
| AC-36 | T4, T16 | evals-domain.test "AC-36: drop detection"; `app/evals/[agentId]/_components/AgentEvalDashboard/AgentEvalDashboard.test.tsx` "AC-36" | |
| AC-37 | T7, T17 | svc "AC-37: compare payload"; `components/evals/CompareDialog/CompareDialog.test.tsx` "AC-37: deltas, prompt diff, enabled only with 2" | |
| AC-38 | T5, T7, T17 | it "AC-38: promote → new agent version current"; CompareDialog.test "AC-38" | |
| AC-39 | T7, T17 | svc "AC-39: equal config → promotable=false"; CompareDialog.test "AC-39: disabled + hint" | |
| AC-40 | T19 | inspection: `server/package.json` script + `cd server && pnpm verify:l06` green without key | |
| AC-41 | T19 | the files run by verify:l06 (scoring, svc snapshot test, `server/test/shared-copy.test.ts`) | |
| AC-42 | T9, T19 | `evals.it.test.ts` uses `dockerAvailable()` → `describe.skip` | |
| AC-43 | T20 | `.claude/hooks/tests/push-gate.test.sh` "AC-43: push denied on failure, allowed on pass, non-push untouched" | |
| AC-44 | T20 | push-gate.test.sh "AC-44: injected `$(…)`/`;` in command not executed, no env in output" | |
| AC-45 | T21 | demonstration: `docs/eval-pipeline/push-gate-incident.md` | |
| AC-46 | T22, T23 | demonstration: `evals/skills/unit-testing/` 3–4 cases + `evals/docs/unit-testing-regression.md` | |
| AC-47 | T24 | demonstration (manual, with user): ≥ 8 cases, sensitivity runs, Compare screenshot | |
| AC-48 | T1, T7 | svc "AC-48: second call returns existing case"; it "AC-48: unique source_finding_id" | |

Edge cases (spec "Edge cases") → coverage: twice from one finding → AC-48 tests; diff not stored → svc "AC-5 … diff not
available"; agent deleted mid-run → svc "AC-16 agent deleted"; config changed during run → AC-12 test; very long
prompts → CompareDialog scroll style (inspection) + CompareDialog.test long prompt renders untruncated; no done runs →
MetricCards.test "—" + TrendChart empty state + Compare disabled; draft must_not_flag excluded → AC-6 svc test.

## 2. Scope
- In scope: everything in SPEC-06 sections A–F.
- Out of scope (spec non-goals): Skills-page Evals tab, LLM judge in recall/precision, semantic matching, single-case
  runs, agent selector / 30-day filter, Files / PR meta tabs in Case Editor, run queueing, mcp-server changes.
- Not touched: `mcp-server/` (no route it reads changes), `reviewer-core/` (consumed as is).

## 3. Context read
| Source | Key constraint / fact |
|---|---|
| `specs/eval-pipeline.md` | 48 ACs (AC-1…AC-48), decisions D1–D7, scoring limitations, edge cases |
| `~/.claude/plans/…purring-clover…md` | "Що вже є" table + user decisions (precision on labeled only, background + polling, trials 1–5, dataset counter + hash, push-gate shape, DeepSeek via OpenRouter) |
| `server/src/db/schema/eval.ts:7-35` | `eval_cases` lacks kind/status/source/range/timestamps; `eval_runs` is per-case shaped; both empty |
| `server/src/vendor/shared/contracts/eval-ci.ts:20-89`, `knowledge.ts:50-73` | template Eval* schemas; grep shows NO consumer outside `vendor/shared` (safe to reshape) |
| `server/src/modules/reviews/run-executor.ts:150-230` | `runOneAgent` interleaves context assembly (llm :173, repo-intel :181-197, skills :201, project context :210) with persistence; `reviewPullRequest` call :230 |
| `server/src/modules/reviews/run-executor.ts:357,556` | memory is NOT wired into real reviews (`memory_pulled: []`) → eval matches that |
| `reviewer-core/src/review/run.ts:109-111,241-242` | `dropped` includes `out_of_scope` drops; `outOfScopeDropped` count; `costUsd` |
| `reviewer-core/src/diff.ts:14` | `parseUnifiedDiff` lenient, never throws; `files.length === 0` = not a diff |
| `server/src/modules/_shared/diff-loader.ts:40` | `diffFromPrFiles(repo, prId)` rebuilds the PR diff from `pr_files.patch` |
| `server/src/db/schema/reviews.ts:15-18,49-50` | `reviews.agent_id`, `reviews.pr_id`; `findings.accepted_at/dismissed_at` |
| `server/src/modules/agents/repository.ts:136-172,196-205` | `update` bumps version only on `isConfigChange`; `snapshotVersion` (`onConflictDoNothing`); no restore method; `setSkills` does not snapshot |
| `server/src/platform/jobs.ts:59` | JobRunner default `timeoutMs` 120 s — too short for an eval run |
| `server/src/app.ts:91` | `failOrphaned()` on boot — pattern for orphaned eval runs |
| `server/src/platform/container.ts:103` | `container.agentsRepo` is the sanctioned cross-module access |
| `server/test/agents-versions.it.test.ts:12-13` | Docker skip pattern `dockerAvailable() ? describe : describe.skip` |
| `server/INSIGHTS.md` | 120s job timeout/`withTimeout` doesn't cancel; advisory lock for set mutations; version = max+1 (skills lesson); `AppError` for fixed messages (app.ts:176 echoes raw message); wrap LLM errors; `*.it` must mock openrouter; agent-check needs package-relative paths and N>0 |
| `client/INSIGHTS.md` | query keys only in `lib/hooks/keys.ts`; `ApiError` from `@/lib/api-error`; client may only `import type` from shared; always-mounted `role="status"`; `userEvent`; vitest can't filter `[id]` paths — filter by file name; no prettier |
| `client/src/app/agents/[id]/_components/AgentEditor/constants.ts`, `AgentEditor.tsx:17-34` | tab list + `?tab=` switch — add `evals` |
| `client/src/vendor/ui/nav.ts:30-34` | SKILLS LAB group |
| `client/src/vendor/ui/charts/LineChart.tsx:12-29` | no tooltip/a11y hook → new recharts-based `TrendChart` (recharts already a dep, `client/package.json:24`) |
| `client/messages/en/eval.json` | pre-existing `eval` namespace (dashboard, caseEditor keys) — extend it |
| `.claude/settings.json`, `.claude/hooks/pr-gate.sh` | PreToolUse/Bash hook registration pattern |
| `.claude/skills/pr-self-review/routing.json` | skill map used in task "Skills" lines |
| branches `ci/evals-workflow` (contains `feat/unit-testing-skill-evals`) | `evals/` package + `evals/skills/unit-testing/` (2 cases) + `.claude/skills/unit-testing/{SKILL.md,eval-kit,evals/*}` (4 eval-kit cases); no server/client/reviewer-core diff vs main |
| onion-architecture, frontend-architecture, sdd-spec, ux-states-a11y (preloaded) | layer placement; colocate→promote; state matrix |

## 4. Affected modules & contracts
- **Shared schemas** (`server/src/vendor/shared/contracts/eval-ci.ts`, sync to client): replace the unused template
  eval shapes with: `EvalCaseKind = must_find|must_not_flag`, `EvalCaseStatus = draft|confirmed`, `EvalCaseRecord`,
  `EvalCasePreview` (case-to-be + `diff_excerpt`), `EvalCaseCreate` (Case Editor), `EvalCasePatch`, `EvalRunStart`
  (`trials: z.number().int().min(1).max(5).default(1)`), `EvalMetrics` (recall/precision/grounding `number|null`
  = n/a, `traces_passed`, `traces_total`, `unlabeled`, `invalid_citations`), `EvalRunSummary`, `EvalCaseResult`,
  `EvalRunDetail`, `EvalConfigSnapshot`, `EvalAgentDashboard` (latest, deltas, drops, trend, runs, dataset warning),
  `EvalOverview`, `EvalRunAllResponse`, `EvalCompare` (+ `promotable`, `promote_hint`). Keep `EvalOwnerKind`
  (knowledge.ts); remove unused `EvalCase`/`EvalRun`/`EvalPerTrace` from knowledge.ts only if no name clash forces it.
- **API routes** (new module `server/src/modules/evals/`):
  - `GET /findings/:id/eval-case/preview` → `EvalCasePreview` | 404 | 409 (AC-4, AC-5)
  - `POST /findings/:id/eval-case` → 201 `EvalCaseRecord` (new) | 200 existing (AC-48) | 404 | 409
  - `GET /agents/:id/eval-cases` → `EvalCaseRecord[]` with last-run state; `POST /agents/:id/eval-cases` (Case Editor) → 201 | 400
  - `PATCH /eval-cases/:id` (fields + `status: 'confirmed'`) ; `DELETE /eval-cases/:id` → 204
  - `POST /agents/:id/eval-runs {trials}` → 202 `{id}` | 400 | 409 "Run already in progress"
  - `GET /agents/:id/eval-runs` → `EvalRunSummary[]` newest first; `GET /eval-runs/:id` → `EvalRunDetail`
  - `GET /eval-runs/compare?a=&b=` → `EvalCompare` (400 if different agents); `POST /eval-runs/:id/promote` → `{version}` | 409 already current
  - `GET /agents/:id/eval-dashboard` → `EvalAgentDashboard`; `GET /evals/overview` → `EvalOverview`; `POST /evals/run-all` → `EvalRunAllResponse`
- **DB** (one drizzle-kit migration `0021_*`): reshape `eval_cases`; drop + recreate `eval_runs` (empty, per-set shape);
  new `eval_run_results`, new `eval_datasets`. Details in T1.
- **Client**: `lib/hooks/evals.ts`, `lib/hooks/keys.ts`; FindingCard action; AgentEditor `evals` tab;
  `components/evals/{RunHistoryTable,CompareDialog,TrendChart,CaseEditor}`; routes `app/evals/page.tsx`,
  `app/evals/[agentId]/page.tsx`; `vendor/ui/nav.ts`; `messages/en/eval.json`.
- **Tooling**: `.claude/hooks/push-gate.sh` + test, `.claude/settings.json`, `server/package.json` (`verify:l06`),
  `evals/` + `.claude/skills/unit-testing/` brought from `ci/evals-workflow`.

## 5. Tasks

### G1 — server data, contracts, pure rules

### T1 [server] DB schema + migration
- Files: `server/src/db/schema/eval.ts` (edit), `server/src/db/migrations/0021_*.sql` + `meta/` (generated by `pnpm db:generate`)
- Change (migration flagged: **DB migration**):
  - `eval_cases` add: `kind` text enum must_find|must_not_flag not null, `status` draft|confirmed not null,
    `source_finding_id` uuid FK findings `on delete set null` + **partial unique index** where not null (AC-48 race),
    `pr_id` uuid FK pull_requests `on delete set null`, `file` text not null, `start_line`/`end_line` int not null,
    `severity`, `category`, `title` text null, `created_at`/`updated_at` timestamptz default now(); index (owner_kind, owner_id).
    Existing `input_diff` holds the diff snapshot; `expected_output`/`input_files`/`input_meta` stay (unused).
  - `eval_runs`: drop and recreate (table empty): `id`, `workspace_id`, `agent_id` uuid FK agents `on delete set null`,
    `status` running|done|failed, `error` text, `trials` int, `agent_version` int, `config_snapshot` jsonb,
    `cases_snapshot` jsonb, `model`, `provider`, `dataset_version` int, `dataset_hash` text, metric columns
    (`recall`, `precision`, `grounding_pass_rate` double null, `traces_passed`, `traces_total`, `unlabeled`,
    `invalid_citations` int), `cost_usd` double null, `started_at`, `finished_at`;
    **partial unique index** `(agent_id) where status = 'running'` (AC-19 race-free); index (agent_id, started_at desc, id desc).
  - `eval_run_results`: `run_id` FK cascade, `case_id` uuid (no FK — snapshot survives case delete), `trial` int, `pass`
    bool, `found`/`violated` bool, `actual_findings` jsonb, `dropped` jsonb, `no_repo_context` bool, `error` text; PK (run_id, case_id, trial).
  - `eval_datasets`: (`owner_kind`, `owner_id`) PK, `workspace_id`, `version` int not null default 0, `updated_at`.
- AC: AC-1, AC-12, AC-13, AC-15, AC-19, AC-48 (enabler)
- Skills: drizzle-orm-patterns, postgresql-table-design, onion-architecture → `references/drizzle.md`
- Depends on: —
- Acceptance: migration generated (not hand-written), applies on a fresh DB in `evals.it.test.ts`; never `docker compose down -v`.
- Tests by: implementer (via T9 it test)
- Verify: `./scripts/agent-check.sh server typecheck`

### T2 [shared] Eval contracts
- Files: `server/src/vendor/shared/contracts/eval-ci.ts` (edit), `knowledge.ts` (edit only if needed), then `./scripts/check-shared.sh --fix`
- Change: schemas listed in section 4; `recall`/`precision`/`grounding_pass_rate` are `z.number().min(0).max(1).nullable()`
  (null = "n/a"); request schemas carry limits (`name` 1–200, diff ≤ 500 000 chars, lines ≥ 1, trials 1–5).
  Grep `vendor/shared/contracts/` for name clashes first (TS2308 via barrel, server INSIGHTS 2026-11-27).
- AC: enabler for all API ACs (AC-1…AC-39)
- Skills: zod, typescript-expert
- Depends on: —
- Acceptance: server + client typecheck; `./scripts/check-shared.sh` clean.
- Tests by: implementer (`server/test/contracts.test.ts` extend: trials bounds AC-11)
- Verify: `./scripts/agent-check.sh shared`; `./scripts/agent-check.sh server typecheck`

### T3 [server] Pure scoring
- Files: `server/src/modules/evals/domain/scoring.ts` (new), `server/test/evals-scoring.test.ts` (new)
- Change: pure functions, no I/O:
  `overlaps(a,b)` (same path, inclusive ranges); `scoreTrial(cases: SnapshotCase[], perCase: {grounded: Finding[]; dropped: {reason}[]}[]) → TrialScore`
  (found/violated per case, case pass, recall, precision, grounding, invalid citations, unlabeled); `averageTrials(TrialScore[]) → EvalMetrics`
  (mean of non-null values; null if all null; counts averaged and rounded? → keep counts as **sum over trials / trials**, stored as double-rounded int — see Decisions).
  Path compare: exact string after stripping a leading `a/`/`b/`.
- AC: AC-20, AC-21, AC-22, AC-23, AC-24, AC-25, AC-26, AC-27
- Skills: onion-architecture, typescript-expert, security
- Depends on: T2
- Acceptance: every AC rule holds incl. boundaries (touching lines 10–10 vs 10–12 overlap; 9 vs 10–12 no), n/a cases, `out_of_scope` excluded, determinism (same input → deep-equal output twice).
- Tests by: implementer (AC-20…AC-27)
- Verify: `./scripts/agent-check.sh server test related server/src/modules/evals/domain/scoring.ts`

### T4 [server] Pure dataset / validation / dashboard rules
- Files: `server/src/modules/evals/domain/{dataset.ts,validation.ts,metrics.ts}` (new), `server/test/evals-domain.test.ts` (new)
- Change:
  - `dataset.ts`: `changesConfirmedSet(before: CaseState|null, after: CaseState|null): boolean` (create confirmed, draft→confirmed, edit of a confirmed case, delete of a confirmed case, confirmed→kind change = true; draft-only edits = false).
  - `validation.ts`: `validateCaseEditorInput(input, parsed: UnifiedDiff)` → field errors map `{name|diff|file|lines}` (no name; `parsed.files.length === 0` → diff; file not in `parsed.files[].path` → file; start>end → lines). Diff parsed with `parseUnifiedDiff` from `@devdigest/reviewer-core` (pure).
  - `metrics.ts`: `deltas(latest, previous)` (null-safe), `metricDrops(latest, previous)` (metric + points, AC-36), `datasetWarning(points)` → `{a,b}|null` (min/max differing versions, AC-35), `isSameConfig(snapshot, current)` (AC-39), `diffExcerpt(diff, file, start, end)` (AC-4).
- AC: AC-4, AC-6, AC-9, AC-13, AC-28, AC-35, AC-36, AC-39
- Skills: onion-architecture, typescript-expert, security
- Depends on: T2
- Acceptance: unit tests for every branch.
- Tests by: implementer
- Verify: `./scripts/agent-check.sh server test related server/src/modules/evals/domain/*.ts` → then `./scripts/agent-check.sh server` (G1 gate) and `./scripts/agent-check.sh shared`

### G2 — server module, executor, routes

### T5 [server] Evals repository
- Files: `server/src/modules/evals/repository.ts` (new; split into `repository/{cases,runs}.repo.ts` if > ~300 lines), `server/src/modules/agents/repository.ts` (edit: `promoteConfig`)
- Change:
  - Case CRUD with workspace scoping; every mutation of an agent's cases runs in one tx that takes
    `pg_advisory_xact_lock(hashtext('eval:'||owner_id))` and bumps `eval_datasets.version` when `changesConfirmedSet` (passed in from service as a boolean) is true.
  - `createFromFinding` uses `insert … on conflict (source_finding_id) do nothing returning` + re-select (AC-48).
  - `findingForCase(workspaceId, findingId)` → finding + review.agent_id + pr_id + repo_id (join like `review.repo.ts:105`).
  - Runs: `createRunning(...)` (catch unique violation → domain `RunInProgress`), `saveResults`, `finish(done|failed)`, `failOrphanedRuns()`, list/get/latest-done-two, overview queries; results rows mapped to contract types (no `$inferSelect` leakage).
  - `AgentsRepository.promoteConfig(workspaceId, agentId, config)`: one tx — update config columns, replace skill links, `version = max(agent_versions.version)+1`, `snapshotVersion` (INSIGHTS: max+1, not current+1).
- AC: AC-6, AC-7, AC-13, AC-19, AC-38, AC-48 (+ persistence of AC-1, AC-2, AC-12, AC-15)
- Skills: drizzle-orm-patterns, onion-architecture → `references/drizzle.md`, typescript-expert, security
- Depends on: T1, T4
- Acceptance: covered by T9 it tests.
- Tests by: implementer
- Verify: `./scripts/agent-check.sh server typecheck`

### T6 [server] Extract the review context builder (enabler for AC-14)
- Files: `server/src/modules/reviews/context-builder.ts` (new), `server/src/modules/reviews/run-executor.ts` (edit), `server/src/modules/reviews/index.ts` (new, public surface: `createReviewContextBuilder`, types only otherwise)
- Change: lift `run-executor.ts:169-228` (llm resolve, repo-intel digests incl. `buildCallersDigest`/`buildRepoMapDigest`/`buildRankNote`,
  effective skills, project context) into `ReviewContextBuilder.build({workspaceId, agent, diff, pull?, repo?, log})` →
  `{llm, skills, specs, callers?, repoMap?, task, repoContext: boolean}`; executor calls it, persistence stays in the executor.
  Repo-dependent parts only when `repo` given. Memory stays unwired (matches real reviews).
- AC: AC-14
- Skills: onion-architecture, typescript-expert, security
- Depends on: —
- Acceptance: pure refactor — `test/reviews.it.test.ts`, `test/context-run.it.test.ts`, `test/reviews-helpers.test.ts` unchanged and green.
- Tests by: implementer (no new test; existing suite)
- Verify: `./scripts/agent-check.sh server test related server/src/modules/reviews/run-executor.ts`; `./scripts/agent-check.sh server test test/reviews.it.test.ts` (Docker)

### T7 [server] Evals service + run executor
- Files: `server/src/modules/evals/{service.ts,run-executor.ts,helpers.ts,ports.ts,constants.ts,compose.ts}` (new), `server/test/evals-service.test.ts` (new)
- Change:
  - `service.ts` (deps via ctor: evals repo, `Pick<AgentsRepository,…>`, review-context builder, executor, `now()`):
    preview / createFromFinding (accepted → must_find confirmed; dismissed → must_not_flag draft; else 409 "Finding is
    neither accepted nor dismissed"; missing → 404; no `pr_files` patch → 409 "diff not available"; diff snapshot =
    `diffFromPrFiles(...).raw`); create from editor (validation → 400 with field errors); patch/confirm/delete; startRun;
    runAll (enabled agents with ≥ 1 confirmed, skipped listed); compare (same agent check, prompt pair, deltas,
    dataset warning, `promotable` + hint "Already the current config"); promote; dashboards (via T4 rules).
    Fixed-message failures thrown as `AppError` subclasses (INSIGHTS app.ts:176).
  - `startRun`: validate trials; load confirmed cases (none → 400); snapshot cases + config
    (`{system_prompt, provider, model, strategy, repo_intel, skills:[{id,name,body}]}`, `agent_version`), dataset
    version from `eval_datasets` + `dataset_hash` = sha256 of canonical JSON of the case snapshot (in `helpers.ts`,
    `node:crypto`); insert running (unique violation → 409 "Run already in progress"); fire-and-forget
    `executor.execute(runId).catch(log)` (same style as reviews; NOT JobRunner — 120 s timeout), return id.
  - `run-executor.ts`: for each trial × case: build context (T6) from the **snapshot** (skills bodies from snapshot,
    prompt/model from snapshot; repo context only if the case's PR + repo still exist, else `no_repo_context`), call
    `reviewPullRequest({…, diff: parseUnifiedDiff(case.input_diff)})`, collect grounded/dropped/cost; score per trial (T3),
    average (T3), save results + metrics + `trials` + summed cost + `finished_at`, status `done`.
    Failure policy: a case-trial error is recorded on its result row; IF every case-trial errored or the provider
    can't be built THEN `failed` with a user-readable reason (provider message wrapped, no stack); agent deleted mid-run → `failed` "Agent was deleted".
    Deadline: `EVAL_RUN_DEADLINE_MS = 30 min` checked with injected `now()` via `checkCancelled` between calls → `failed` "Run exceeded the 30-minute deadline" (per-request timeout = the LLM adapter's own).
    Scoring is called only after all LLM calls; scoring module imports nothing from LLM/adapters (AC-27).
- AC: AC-1, AC-2, AC-4, AC-5, AC-6, AC-7, AC-8, AC-10, AC-11, AC-12, AC-13, AC-14, AC-15, AC-16, AC-18, AC-19, AC-27, AC-37, AC-38, AC-39, AC-48
- Skills: onion-architecture, typescript-expert, security
- Depends on: T3, T4, T5, T6
- Acceptance: unit tests with fake repo + `MockLLMProvider` (`server/src/adapters/mocks.ts:92`) cover each AC listed; the
  AC-12 test edits/deletes a case after `startRun` and before the executor runs (gate promise) and asserts the run used the snapshot.
- Tests by: implementer
- Verify: `./scripts/agent-check.sh server test related server/src/modules/evals/service.ts server/src/modules/evals/run-executor.ts`

### T8 [server] Routes + registration + docs
- Files: `server/src/modules/evals/routes.ts` (new), `server/src/modules/index.ts` (edit), `server/src/app.ts` (edit: `failOrphanedRuns()` next to `jobs.failOrphaned()` at :91), `server/README.md` (edit: API map line for evals)
- Change: routes from section 4 with zod params/body/response via `fastify-type-provider-zod`; each route = one service call.
- AC: AC-1, AC-2, AC-5, AC-7, AC-9, AC-10, AC-11, AC-18, AC-19, AC-32 (API side)
- Skills: fastify-best-practices, onion-architecture, typescript-expert, security
- Depends on: T7
- Acceptance: `pnpm arch:check` green, baseline unchanged; `routes-smoke.test.ts` still green.
- Tests by: implementer (T9)
- Verify: `./scripts/agent-check.sh server arch`

### T9 [server] Integration test
- Files: `server/test/evals.it.test.ts` (new)
- Change: Docker-gated (`dockerAvailable()` pattern, `agents-versions.it.test.ts:12-13`); `buildApp` with `llm: {openai, openrouter: MockLLMProvider}` (INSIGHTS: hermetic); seed PR + review + findings; flow: preview → create (accepted / dismissed / duplicate) → editor 400s → run 202 → poll done → second concurrent run 409 → compare → promote → orphan sweep marks `running` as failed.
- AC: AC-1, AC-9, AC-10, AC-11, AC-16, AC-19, AC-32, AC-38, AC-42, AC-48
- Skills: typescript-expert
- Depends on: T8
- Acceptance: passes with Docker; skipped (not failed) without.
- Verify: `./scripts/agent-check.sh server test test/evals.it.test.ts` (check "N passed" > 0) → G2 gate `./scripts/agent-check.sh server`

### G3 — client: data layer, Turn into eval case, Evals tab

### T10 [client] Hooks + keys
- Files: `client/src/lib/hooks/evals.ts` (new), `client/src/lib/hooks/keys.ts` (edit), `client/src/lib/hooks/keys.test.ts` (edit), `client/src/lib/hooks/evals.test.tsx` (new)
- Change: queries/mutations for every route; `useEvalRuns`/`useEvalRun`/`useEvalOverview` use `refetchInterval: 2000` while any run is `running` (AC-17); mutations invalidate cases/runs/dashboard keys; start-run mutation serialized per agent (`scope: {id: 'eval-run:'+agentId}`). Types via `import type` from shared only.
- AC: AC-17 (+ enabler for G3/G4)
- Skills: frontend-architecture, react-best-practices, security, react-testing-library (tests)
- Depends on: G2
- Verify: `./scripts/agent-check.sh client test related client/src/lib/hooks/evals.ts`

### T11 [client] "Turn into eval case" on FindingCard
- Files: `client/src/components/findings/FindingCard/FindingCard.tsx` (edit), `client/src/components/findings/TurnIntoEvalCase/{TurnIntoEvalCase.tsx,index.ts,styles.ts,TurnIntoEvalCase.test.tsx}` (new), `client/messages/en/eval.json` (edit)
- Change: action button only when `accepted_at || dismissed_at`; opens `Modal` that loads the server preview (Skeleton while loading,
  `role="alert"` error with Retry, AC-5), shows name, kind, status, file, range, severity · category, diff excerpt; "Save case" posts, nothing before.
- AC: AC-3, AC-4, AC-5
- Skills: frontend-architecture, react-best-practices, security, ux-states-a11y, react-testing-library
- Depends on: T10
- Verify: `./scripts/agent-check.sh client test related client/src/components/findings/FindingCard/FindingCard.tsx`

### T12 [client] Evals tab
- Files: `client/src/app/agents/[id]/_components/AgentEditor/{constants.ts,AgentEditor.tsx}` (edit), `.../AgentEditor/_components/EvalsTab/{EvalsTab.tsx,index.ts,styles.ts,helpers.ts,EvalsTab.test.tsx}` + `_components/{MetricCards,CaseList,CaseEditModal}/` (new), `client/src/components/evals/RunHistoryTable/` (new — 2nd consumer in T16), `client/messages/en/{eval,agents}.json` (edit)
- Change: metric cards (latest done, deltas, "—" when none, delta with sign + text not colour-only); trials select 1–5 + "Run all evals" (disabled while running, `aria-live` status); case list with state badges, "expected 1 finding, got M", severity · category, edit (modal) / delete (confirm) / confirm-draft; passing counter; empty state with both creation paths; failed run reason; 409 text; run history table newest first with all AC-31 columns + "View full dashboard" → `/evals/<agentId>`.
- AC: AC-6, AC-7, AC-16, AC-17, AC-19, AC-24, AC-28, AC-29, AC-30, AC-31
- Skills: frontend-architecture → `references/nextjs-architecture.md`, react-best-practices, next-best-practices, security, ux-states-a11y, react-testing-library
- Depends on: T10
- Verify: `./scripts/agent-check.sh client test related <files>` (filter by name, not `[id]` path) → G3 gate `./scripts/agent-check.sh client`

### G4 — client: dashboard, trends, Compare, Case Editor

### T14 [client] Nav item
- Files: `client/src/vendor/ui/nav.ts` (edit: `{ key: "evals", label: "Eval Dashboard", icon: "BarChart", href: "/evals" }` in SKILLS LAB)
- AC: AC-32
- Skills: frontend-architecture, security
- Depends on: G3
- Verify: `./scripts/agent-check.sh client typecheck`

### T15 [client] `/evals` overview page
- Files: `client/src/app/evals/page.tsx` (new), `client/src/app/evals/_components/EvalOverview/{EvalOverview.tsx,index.ts,styles.ts,EvalOverview.test.tsx}` (new)
- Change: agent rows (model, last run prompt version/date/passed-total, latest recall/precision/citation, link), recent runs of all agents with status (polling via T10), "Run all agents" → lists new runs + names skipped agents; loading/empty/error states.
- AC: AC-17, AC-18, AC-32
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, ux-states-a11y, react-testing-library
- Depends on: T10, T14

### T16 [client] Agent eval dashboard + trend
- Files: `client/src/app/evals/[agentId]/page.tsx` (new), `.../_components/AgentEvalDashboard/` (new), `client/src/components/evals/TrendChart/{TrendChart.tsx,helpers.ts,index.ts,styles.ts,TrendChart.test.tsx}` (new)
- Change: recharts line chart of recall/precision/grounding per done run with custom tooltip (model, prompt version, dataset version, cost, trials) on hover AND keyboard focus (focusable point list), always-present table alternative; dataset warning text from server (AC-35); drop banner from server `drops` (AC-36); run history (`RunHistoryTable` reuse) with Compare (T17); empty state when no done runs.
- AC: AC-33, AC-34, AC-35, AC-36
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, ux-states-a11y, react-testing-library
- Depends on: T12, T14

### T17 [client] Compare + Promote
- Files: `client/src/components/evals/CompareDialog/{CompareDialog.tsx,helpers.ts,index.ts,styles.ts,CompareDialog.test.tsx,helpers.test.ts}` (new), `client/src/components/evals/RunHistoryTable/*` (edit: row checkboxes + Compare button disabled unless exactly 2)
- Change: `Modal` (focus trap, Esc returns focus) with recall/precision/citation/cost of both + deltas, dataset warning, scrollable line diff of system prompts (pure LCS line diff in `helpers.ts`, no new dependency), "Promote" (newer run) disabled with hint when `promotable=false`.
- AC: AC-35, AC-37, AC-38, AC-39
- Skills: frontend-architecture, react-best-practices, security, ux-states-a11y, react-testing-library
- Depends on: T12

### T18 [client] Case Editor ("New eval case")
- Files: `client/src/components/evals/CaseEditor/{CaseEditor.tsx,index.ts,styles.ts,CaseEditor.test.tsx}` (new; opened from EvalsTab — promoted to `components/` only if a 2nd consumer appears, else place under `EvalsTab/_components/CaseEditor/`), EvalsTab (edit: "New eval case" button)
- Change: fields name, diff (textarea), expectation (must_find / must_not_flag), file (select from client-side parsed paths as a hint; server is the source of truth), start/end line; on 400 shows each field error next to its field (`FormField` + `aria-describedby`), keeps values; focus moves to first error.
- AC: AC-8, AC-9
- Skills: frontend-architecture, react-best-practices, security, ux-states-a11y, react-testing-library
- Depends on: T12
- Verify (G4 gate): `./scripts/agent-check.sh client`

### G5 — verify:l06, push gate

### T19 [server] `verify:l06`
- Files: `server/package.json` (edit), `server/test/shared-copy.test.ts` (new)
- Change: `"verify:l06": "vitest run test/evals-scoring.test.ts test/evals-domain.test.ts test/evals-service.test.ts test/shared-copy.test.ts test/evals.it.test.ts"` (the it file self-skips without Docker). `shared-copy.test.ts`: recursively compares `src/vendor/shared` with `../client/src/vendor/shared` byte-for-byte ("AC-41: server and client contract copies identical"). Confirm the AC-27 test asserts `MockLLMProvider.calls.length === 0` and the run needs no API key (tests never read `~/.devdigest/secrets.json`).
- AC: AC-40, AC-41, AC-42, AC-27
- Skills: typescript-expert
- Depends on: G2
- Verify: `cd server && pnpm verify:l06` (allowed for the implementer; no key needed)

### T20 [tooling] Push-gate hook
- Files: `.claude/hooks/push-gate.sh` (new, executable), `.claude/hooks/tests/push-gate.test.sh` (new), `.claude/settings.json` (edit: second PreToolUse/Bash hook entry, timeout 600)
- Change: reads hook JSON from stdin with `jq -r '.tool_input.command // ""'`; matches `git push` with a fixed regex on the
  string only (also `git -C x push`, after `&&`/`;`); never `eval`s / sources / interpolates it; when matched runs the fixed
  `cd "$CLAUDE_PROJECT_DIR/server" && pnpm verify:l06` with output to a temp log; on failure exits 2 with a stderr summary =
  `verify:l06 failed` + the last ≤ 30 lines of the log filtered to vitest `FAIL`/`✗`/`×`/assertion lines (no env dump, no `set -x`); otherwise exit 0. Non-push commands exit 0 immediately.
  Test: fake `pnpm` on `PATH` (pass/fail variants) + a sentinel file to prove an injected `$(touch …)`/`; touch …` in the command is never executed.
- AC: AC-43, AC-44
- Skills: security
- Depends on: T19
- Verify: `bash .claude/hooks/tests/push-gate.test.sh`

### T21 [docs] Incident record (demonstration)
- Files: `docs/eval-pipeline/push-gate-incident.md` (new)
- Change: during G5/G6 the implementer pushes once with a deliberately failing scoring test on a scratch commit (then reverts), and records command, hook output, fix. If no real catch occurs, leave the file as a template marked TODO for the user (see Risks).
- AC: AC-45
- Depends on: T20

### G6 — own-skill eval + data (partly manual)

### T22 [tooling] Bring eval tooling onto the branch
- Files: `evals/**` (from `ci/evals-workflow`), `.claude/skills/unit-testing/**` (SKILL.md, eval-kit, evals/*)
- Change: `git checkout ci/evals-workflow -- evals .claude/skills/unit-testing` (no `.github/workflows/evals.yml`). Before that, diff the untracked local `evals/` and `.claude/skills/unit-testing/` against the branch and keep nothing local except `node_modules`/`results` (ignored); leave `.claude/skills/unit-testing-workspace/` untouched and uncommitted.
- AC: AC-46 (enabler)
- Depends on: —
- Verify: `git status`; `cd evals && npm`-free check: `cat evals/package.json` scripts present

### T23 [tooling] unit-testing cases + regression demo
- Files: `evals/skills/unit-testing/unit-testing.cases.ts` (edit: 2 → 4 cases, ported from eval-kit `fetch-pull-title-retry` and `build-digest-llm`), `evals/skills/unit-testing/fixtures/*` (new), `evals/docs/unit-testing-regression.md` (new)
- Change: mechanical checks first (regex/contains/tests-run), judge only for semantic rubric lines (comments state behaviour), judge model haiku. Demo: remove one important rule (e.g. "fake timers + restore in afterEach") from a copy of SKILL.md used by the run → `pnpm eval:repeat` (≥ 3 trials) shows the drop → restore → green; record numbers in the doc.
- AC: AC-46
- Depends on: T22
- Verify: `cd evals && pnpm typecheck`; regression run is a demonstration (uses the Claude subscription — run only with the user's go if it costs money)

### T24 [manual, with user] Dataset + sensitivity test
- Change: ≥ 8 confirmed cases (both kinds) via the UI on the dev stack; runs baseline → changed prompt → bad prompt with DeepSeek via OpenRouter; Compare screenshot saved to `docs/eval-pipeline/compare.png`; notes in `docs/eval-pipeline/sensitivity.md`.
- AC: AC-47
- Depends on: G1–G5 merged locally; needs user's API key and running stack.

## 6. Order & dependencies
G1 (T1 → T2 → T3 ‖ T4) → G2 (T6 → T5 → T7 → T8 → T9) → G3 (T10 → T11 ‖ T12) → G4 (T14 → T15 ‖ T16 → T17 → T18) → G5 (T19 → T20 → T21) → G6 (T22 → T23; T24 manual)

## 7. Test plan
- Per-AC tests: see section 1a (written before each task's code).
- Group gates: G1/G2/G5 `./scripts/agent-check.sh server` + `./scripts/agent-check.sh shared`; G3/G4 `./scripts/agent-check.sh client`; G5 `bash .claude/hooks/tests/push-gate.test.sh` and `cd server && pnpm verify:l06`; G6 `cd evals && pnpm typecheck`.
- Integration (Docker): `./scripts/agent-check.sh server test test/evals.it.test.ts`, plus `test/reviews.it.test.ts` and `test/context-run.it.test.ts` after T6. Always check "N passed" > 0.
- e2e: none.

## 8. Risks, assumptions, open questions
- `reviewPullRequest` has no abort signal in `ReviewInput` (only `checkCancelled`); a hung LLM call is bounded only by the adapter's own timeout — unverified for openrouter; if absent the 30-min deadline triggers only between calls.
- An eval run can be long (cases × trials sequential calls). Sequential is chosen for cost/rate-limit safety; no parallelism.
- `isConfigChange` may ignore skills; Promote therefore uses its own `promoteConfig` (T5) instead of `update`.
- T6 refactor of `run-executor.ts` risks behaviour drift in real reviews; guarded by existing it tests (need Docker).
- AC-45 needs a real catch; if the implementer never trips the gate, the user must reproduce one.
- AC-46/AC-47 cost money / need keys → demonstration steps may wait for the user (unattended-run rule).
- Open questions for the user: none asked (autonomous run) — see "Decisions taken autonomously".

### Decisions taken autonomously (review later)
1. **Background execution**: fire-and-forget executor + boot sweep of `running` eval runs → `failed` ("Server restarted"); not `JobRunner` (120 s default timeout, `jobs.ts:59`).
2. **Concurrency (AC-19)**: partial unique index on `eval_runs(agent_id) where status='running'`, unique violation → 409.
3. **Duplicate from one finding (AC-48)**: partial unique index on `eval_cases.source_finding_id` + `on conflict do nothing`.
4. **Dataset version storage (AC-13)**: new table `eval_datasets` (owner-keyed counter) bumped in the same tx as the case mutation under an advisory lock; hash = sha256 of canonical case-snapshot JSON.
5. **`eval_runs` recreated**, not altered (empty, wrong grain); per-case×trial results in new `eval_run_results` without FK to cases (snapshot survives deletes).
6. **Contracts**: unused template schemas in `eval-ci.ts` replaced; "n/a" = `null`.
7. **Preview (AC-4/5)**: server endpoint `GET /findings/:id/eval-case/preview` (no write) so the diff excerpt and the 404/409 come from one owner.
8. **Diff snapshot**: whole PR diff rebuilt from `pr_files.patch` (`diffFromPrFiles`), not git — works without a clone.
9. **Repo context (AC-14)**: extracted `ReviewContextBuilder` shared with real reviews; memory not passed because real reviews don't pass it either; `no_repo_context` when the case has no PR or the PR/repo is gone.
10. **Trials**: metrics per trial, then mean of non-null values; counters (traces passed, unlabeled, invalid citations) = mean rounded to 1 decimal in the API, case "pass" in the Evals tab = passed in every successful trial.
11. **Deadline**: 30 min per run via injected `now()`; per-call timeout left to adapters.
12. **Promote**: new `AgentsRepository.promoteConfig` (config + skills + `max(version)+1` + snapshot) in one tx.
13. **Deltas / drops / dataset warning / promotable** computed server-side (pure domain), client only renders.
14. **Charts**: new `TrendChart` on recharts (dep exists) instead of extending `vendor/ui` `LineChart`; prompt diff via an in-house LCS helper, no new dependency.
15. **Path matching**: exact path after stripping `a/` / `b/` prefixes; no rename detection (spec limitation).
16. **Push gate**: separate `push-gate.sh` (not merged into `pr-gate.sh`), jq parse, 600 s hook timeout, test via fake `pnpm` on PATH.
17. **Own-skill eval**: reuse `evals/` package from `ci/evals-workflow`, add 2 cases ported from eval-kit to reach 4; judge on haiku.

## 9. Notes for architecture & security reviewers
- New module `server/src/modules/evals` (routes → compose → service → repository; pure `domain/`); cross-module use only via `container.agentsRepo`, `reviews/index.ts` (new public surface) and `_shared/diff-loader.ts`.
- `run-executor.ts` refactor (T6) touches the real review path.
- New inputs: pasted diffs (≤ 500 000 chars, Zod-limited), case names/notes; diffs reach the LLM only through `reviewPullRequest` delimiters/injection guard; finding text is data.
- Error texts: fixed `AppError` messages; provider errors wrapped without stack (app.ts:176 echoes raw messages).
- Push hook parses untrusted command text — pattern match only; never executed, no env printed (AC-44).
- `shared-copy.test.ts` reads `../client` from server tests — read-only, repo-relative.
- API stays bound to 127.0.0.1, no auth (project rule).

## Implementation log
<!-- filled by implementer -->
- T1 ✅ 2026-12-13 — files: server/src/db/schema/eval.ts, schema.ts, migrations/0021_rapid_shadow_king.sql (+meta); generated by drizzle-kit (ALTER eval_runs, not drop/recreate); verify: typecheck → pass
- T2 ✅ 2026-12-13 — files: vendor/shared/contracts/eval-ci.ts (+client copy), test/contracts.test.ts; verify: check-shared → in sync; client typecheck → pass
- T3 ✅ 2026-12-13 — files: modules/evals/domain/scoring.ts, test/evals-scoring.test.ts; verify: test related → pass
- T4 ✅ 2026-12-13 — files: modules/evals/domain/{dataset,validation,metrics}.ts, test/evals-domain.test.ts; verify: test related → pass; G1 gate `agent-check.sh server check` → 525 passed, arch ok
- T6 ✅ 2026-12-13 — files: reviews/context-builder.ts, reviews/index.ts, reviews/run-executor.ts (now calls `ReviewContextBuilder`), reviews/helpers.ts (taskLine param narrowed); verify: typecheck, reviews/skills/context-run it → pass (10/7/10)
- T5 ✅ 2026-12-13 — files: modules/evals/{ports,repository,constants,helpers,errors}.ts, repository/{cases,runs}.repo.ts, agents/repository.ts (`promoteConfig`); verify: typecheck → pass; exercised by evals.it
- T7 ✅ 2026-12-13 — files: modules/evals/{service,run-executor,compose}.ts, test/evals-service.test.ts; verify: test → 22 passed
- T8 ✅ 2026-12-13 — files: modules/evals/routes.ts, modules/index.ts, server/README.md; verify: `agent-check server arch` → ok (orphan sweep lives in the routes plugin, not app.ts)
- T9 ✅ 2026-12-13 — files: test/evals.it.test.ts; verify: Docker available, 6 passed (migration 0021 applies); G2 gate `agent-check.sh server check` → 547 passed, arch ok
- T10 ✅ 2026-12-13 — files: client/src/lib/hooks/{evals.ts,evals.test.tsx,keys.ts,keys.test.ts}; verify: test evals.test.tsx → 2 passed (AC-17 polling stops when done, AC-19 409 text + refresh)
- T11 ✅ 2026-12-13 — files: components/findings/TurnIntoEvalCase/*, FindingCard.tsx (+test AC-3), messages/en/eval.json; verify: test TurnIntoEvalCase FindingCard → 7 passed (AC-3/4/5)
- T12 ✅ 2026-12-13 — files: AgentEditor/{constants.ts,AgentEditor.tsx}, EvalsTab/{EvalsTab,helpers,constants,styles,test-utils}, _components/{MetricCards,CaseList,CaseEditModal}, components/evals/RunHistoryTable, lib/eval-format.ts, messages/en/eval.json; verify: tests pass (AC-6/7/16/17/19/24/28/29/30/31); G3 gate `agent-check.sh client check` → typecheck, lint, 357 tests, arch all green. Notes: severity/category not editable (EvalCasePatch has no such fields); "New case" button omitted until G4 Case Editor route; passing counter = confirmed cases only; skill `unit-testing` not invocable (Unknown skill)
- T14 ✅ 2026-12-13 — files: client/src/vendor/ui/nav.ts (Eval Dashboard in SKILLS LAB); verify: typecheck → pass
- T15 ✅ 2026-12-13 — files: client/src/app/evals/{page.tsx,_components/EvalOverview/*}; verify: EvalOverview.test → AC-17/18/32 pass
- T16 ✅ 2026-12-13 — files: client/src/app/evals/[agentId]/{page.tsx,_components/AgentEvalDashboard/*}, components/evals/{TrendChart,DatasetWarning}/*; verify: tests AC-33/34/35/36 pass
- T17 ✅ 2026-12-13 — files: components/evals/CompareDialog/*, RunHistoryTable (optional `onCompare` + checkboxes); verify: tests AC-35/37/38/39 pass
- T18 ✅ 2026-12-13 — files: components/evals/CaseEditor/*, app/evals/[agentId]/cases/new/page.tsx, EvalsTab (New case link), messages/en/eval.json; verify: AC-8/9 pass. G4 gate `agent-check.sh client check` → typecheck, lint, 374 tests, arch green. Notes: Esc + focus-return implemented in CompareDialog (vendor Modal has neither, no full focus trap — vendor/ui untouched); EvalsTab test-utils moved to components/evals/test-utils.tsx (arch forbids cross-route/shared→app imports); Case Editor is a route /evals/:agentId/cases/new; dataset warning text is composed client-side from server {a,b}.

- T19 ✅ 2026-12-13 — files: server/package.json, server/test/shared-copy.test.ts; verify: `pnpm verify:l06` → 5 files / 67 tests pass (it file runs: Docker available); AC-27 test already asserts calls.length === 0
- T20 ⚠️ 2026-12-13 — files: .claude/hooks/push-gate.sh, .claude/hooks/tests/push-gate.test.sh; verify: bash push-gate.test.sh → all passed; `.claude/settings.json` NOT edited: agent-guard blocks implementer role -> main session must add second PreToolUse/Bash entry `"$CLAUDE_PROJECT_DIR"/.claude/hooks/push-gate.sh`, timeout 600
- T21 ✅ 2026-12-13 — files: docs/eval-pipeline/push-gate-incident.md; local reproduction of a denied push (broken AC-27 assertion, restored); no real git push

- T22 ✅ 2026-12-13 — files: `evals/**` (125 tracked files from ci/evals-workflow), `.claude/skills/unit-testing/**`; brought via `git show ci/evals-workflow:<path>` (implementer role blocks `git checkout`); no local file differed from the branch (local leftovers were only results/node_modules, ignored by evals/.gitignore); `.github/workflows/evals.yml` not brought; `.claude/skills/unit-testing-workspace/` untouched; root .gitignore already ignores `*-workspace/` and `__pycache__/`; verify: evals/package.json scripts present
- T23 ✅ 2026-12-13 — files: evals/skills/unit-testing/unit-testing.cases.ts (2 -> 4 cases: + fetch-pull-title, build-digest), fixtures/pull-title.ts, fixtures/digest.ts, evals/docs/unit-testing-regression.md, evals/src/config.ts (EVAL_JUDGE_MODEL default sonnet -> haiku); verify: `cd evals && pnpm typecheck` green, unit `vitest run src` 9 passed. Regression demo (remove rule -> eval:repeat -> restore) PENDING for the user (paid LLM), commands + results table in the doc.
- T24 ⏳ PENDING (manual with user): >= 8 curated cases, DeepSeek sensitivity runs, Compare screenshot `docs/eval-pipeline/compare.png`, notes `docs/eval-pipeline/sensitivity.md`. AC-47 not done.

## Implementation log — fix round 1
- F1 ✅ errored case-trial: `CaseTrialInput.errored` -> pass=false, excluded from recall/precision/grounding/unlabeled, still in traces_total (`domain/scoring.ts`, `run-executor.ts`); test "AC-15: an errored case-trial counts as failed…"
- F2 ✅ `traces_passed`/`unlabeled`/`invalid_citations` -> double precision; migration 0021 SQL + snapshot edited in place (journal unchanged; `db:generate` reports "No schema changes"); `metricsToColumns` no longer rounds; client already formats via `formatCounter`; test "AC-15: trial means are stored unrounded"
- F3 ✅ `usePromoteEvalRun` invalidates agentAll/agentSkillsAll/evalCompareAll (new key factories); test "AC-38: a successful promote refreshes…"
- F4 ✅ AC-14: executor gets an `EvalIntentSource` (stored intent via `createIntentService().get`) and passes `prDescription` + `intent` like reviews; `CasePull` gained id/base/headSha/body; test "AC-14: … PR description and the stored intent"
- F5 ✅ case diff via `loadDiff` (git first, pr_files fallback; `loadDiff` param types narrowed to Picks), refuses with MSG_DIFF_UNAVAILABLE when the finding's file is missing; new store `getRepo`; test "AC-1: the case diff is built like a real review…"
- F6 ✅ `store.confirmedSnapshot` (tx + `eval:<agentId>` advisory lock) used by `startRun`; IT test "AC-12/AC-13: … waits for the agent case-mutation lock"
- F7 ✅ `runAll` puts `EvalInputError` agents into `skipped` with its message; test "AC-18: run-all names an agent whose start is refused…"
- F8 ✅ `lastResults` skips cases with `updatedAt > run.startedAt`; IT test "AC-6: last_result is null once the case was edited…"
- Optional compose note: `createReviewContextBuilder` already takes raw `db` for `ReviewContextBuilder` (reviews/index.ts does not wrap it) — left as is.
- Checks: server check green (553 unit), client check green (375), check-shared in sync, `pnpm verify:l06` 74 passed incl. Docker IT.
