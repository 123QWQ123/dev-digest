# Development Plan: Single-case run (SPEC-06 G) + Skill Evals (SPEC-07)

- Status: DONE        <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 1
- Date: 2026-12-15
- Modules: server | client (shared contracts copied server → client)
- Spec: `specs/eval-pipeline.md` (SPEC-06 rev 2, Status approved 2026-12-15) — section G only: AC-49–AC-61, AC-29 rev-2 note, D8–D11.
  Rev 1 (AC-1–AC-48) is implemented and NOT re-planned.
  `specs/2026-12-15-skill-evals.md` (SPEC-07, Status approved 2026-12-15) — AC-1–AC-20, D1–D7.
- Branch: `feat/eval-pipeline` (already checked out; the main session commits)
- Execution mode: single-agent, group by group (G1 → G2 → G3 → G4), commit per group — user, 2026-12-15; run with `/run-plan` in a new chat

AC IDs are prefixed to avoid clashes: `S6/AC-n` = SPEC-06, `S7/AC-n` = SPEC-07.

## 0. Execution mode
- Recommended: **single-agent, group by group** (G1 → G2 → G3 → G4, one commit per group by the main session).
  Reasons: 27 tasks in 2 packages, but G3 and G4 change the same files G1/G2 just changed (evals repository, executor,
  service, `CaseList`, `TurnIntoEvalCase`), two migrations and two shared-contract changes that must land in order —
  parallel implementers would collide on the same files. Each group ends with its own green checkpoint, so a
  multi-agent run is still possible (one implementer per group, strictly in order).
- Multi-agent grouping (strictly sequential, no parallel groups — every group depends on the previous one):
  G1 = T1–T7 [server + shared] case-check backend → G2 = T8–T13 [client] case-check UI + promotion of the shared eval
  UI → G3 = T14–T22 [server + shared] skill evals backend → G4 = T23–T27 [client] skill evals UI →
  architecture-reviewer ‖ /code-review → fix rounds (max 2) → plan-verifier → user runs /pr-self-review.
- Single-agent pass: T1 → … → T27 in one implementer run (writes the AC tests spec-first), stopping at each group
  checkpoint (below) → /code-review (+ architecture-reviewer: two packages, two migrations) → fix round(s) →
  plan-verifier → /pr-self-review.
- Group checkpoints (must be green before the next group starts):
  - G1: `./scripts/agent-check.sh shared` · `./scripts/agent-check.sh server` · `cd server && pnpm verify:l06`
    (incl. `test/evals.it.test.ts`, Docker via testcontainers — `server/INSIGHTS.md:65`).
  - G2: `./scripts/agent-check.sh client`.
  - G3: same as G1.
  - G4: `./scripts/agent-check.sh client` · `./scripts/agent-check.sh shared`.
- Tests by: implementer (spec-first, test names start with `S6/AC-n` / `S7/AC-n`). No test calls a model
  (`MockLLMProvider` only).

## 1. Goal & done criteria
SPEC-06 G: one saved case (draft or confirmed) can be run once with its owner agent's current config from the case row,
the Case Editor (edit) and the "Turn into eval case" dialog (after Save, optionally "Run on save"); its result
(pass/fail, expected N / got M, duration, cost, or a fixed failure reason) is stored only as the case's last result —
never an eval run, never in history / metrics / trends / Compare / dataset version (D9).
SPEC-07: a skill gets its own cases (Evals tab on the Skills page, Case Editor, owner choice in "Turn into eval case"),
its own dataset version, background runs inside a chosen host agent with ONLY this skill attached (snapshot of skill +
host), the same deterministic scoring, metrics/deltas/history on the tab, per-case Run (SPEC-06 G behaviour), and a
Skills section on the Eval Dashboard.
Done = every AC in section 1a has an implementation and a passing test, `pnpm verify:l06` is green with the new
model-free tests, and both shared copies are identical.

## 1a. Traceability (AC → task → test → commit)
| AC-ID | Tasks | Test(s) that verify it | Commit |
|---|---|---|---|
| S6/AC-29 (rev 2 note) | T10 | `client/src/components/evals/CaseList/CaseList.test.tsx` — "S6/AC-29: each row has a Run action" | 7f6e0f8 |
| S6/AC-49 | T4, T5, T6, T10 | `server/test/evals-case-check.test.ts` — "S6/AC-49: a case check reviews the frozen diff once with the agent's current prompt/model/provider/strategy/repo-intel/effective skills"; `CaseList.test.tsx` — "S6/AC-49: Run posts a case check" | faddec6 · 7f6e0f8 |
| S6/AC-50 | T4, T6, T8, T10, T11, T13 | `evals-case-check.test.ts` — "S6/AC-50: a running check is reported as check_running on list and GET case"; `CaseList.test.tsx` — "S6/AC-50: control disabled with Running… (polite) while check_running, also after reload" | faddec6 · 7f6e0f8 |
| S6/AC-51 | T3, T5, T9, T10, T11, T13 | `server/test/evals-domain.test.ts` — "S6/AC-51…"; `client/src/lib/eval-format.test.ts` — "S6/AC-51: Last run passed · expected 1 finding, got 1 · 1.8s · $0.02 / — without cost"; `CaseList.test.tsx`, `CaseEditModal.test.tsx`, `TurnIntoEvalCase.test.tsx` — "S6/AC-51: result line" | faddec6 · 7f6e0f8 |
| S6/AC-52 | T3, T4 | `evals-domain.test.ts` — "S6/AC-52: newer of run vs check; edited after start → never run"; `evals.it.test.ts` — "S6/AC-52: list shows the newer of run and check" | faddec6 |
| S6/AC-53 | T4, T6 | `evals-case-check.test.ts` — "S6/AC-53: a check creates no eval run and leaves the dataset version unchanged"; `evals.it.test.ts` — "S6/AC-53: no eval_runs row, history/overview unchanged" | faddec6 |
| S6/AC-54 | T5 | `evals-case-check.test.ts` — "S6/AC-54: provider error / deadline / agent deleted → failed with the fixed reason, no provider text, not passed" | faddec6 |
| S6/AC-55 | T2, T4, T6 | `evals-case-check.test.ts` — "S6/AC-55: second check while one runs → 409 Case run already in progress"; `evals.it.test.ts` — "S6/AC-55: unique running index" | faddec6 |
| S6/AC-56 | T2, T6 | `evals-case-check.test.ts` — "S6/AC-56: a check is accepted while a full run of the agent is running" | faddec6 |
| S6/AC-57 | T6, T10 | `evals-case-check.test.ts` — "S6/AC-57: a draft can be checked and stays out of the next run snapshot"; `CaseList.test.tsx` — "S6/AC-57: draft row has Run and shows its result" | faddec6 · 7f6e0f8 |
| S6/AC-58 | T13 | `TurnIntoEvalCase.test.tsx` — "S6/AC-58: Run case appears only after Save (or existing case) and shows progress + result in the dialog" | 7f6e0f8 |
| S6/AC-59 | T11, T12, T13 | `TurnIntoEvalCase.test.tsx`, `CaseEditModal.test.tsx`, `CaseEditor.test.tsx` — "S6/AC-59: Run on save off on open; on → save starts a check; not remembered" | 7f6e0f8 |
| S6/AC-60 | T11 | `CaseEditModal.test.tsx` — "S6/AC-60: edit shows last result line (or never run) and Run case" | 7f6e0f8 |
| S6/AC-61 | T6, T10, T11 | `evals-case-check.test.ts` — "S6/AC-61: unknown case → 404 Eval case not found; agent gone → 404 Agent not found"; `CaseList.test.tsx` — "S6/AC-61: error text next to the control" | faddec6 · 7f6e0f8 |
| S7/AC-1 | T24 | `client/src/app/skills/_components/SkillsView/_components/SkillEvalsTab/SkillEvalsTab.test.tsx` — "S7/AC-1: list, counter, Run/Edit/Delete per row" | d755b86 |
| S7/AC-2 | T24 | `SkillEvalsTab.test.tsx` — "S7/AC-2: empty state text + New eval case action" | d755b86 |
| S7/AC-3 | T16, T19, T20, T25 | `server/test/evals-skill.test.ts` — "S7/AC-3: Case Editor case owned by the skill, confirmed, same 400s"; `CaseEditor.test.tsx` — "S7/AC-3: skill owner posts to /skills/:id/eval-cases" | 77c305a · d755b86 |
| S7/AC-4 | T16, T24 | `evals-skill.test.ts` — "S7/AC-4: edit/delete a skill case bumps the skill's dataset"; `SkillEvalsTab.test.tsx` — "S7/AC-4: list shows the change after success" | 77c305a · d755b86 |
| S7/AC-5 | T16 | `evals-skill.test.ts` — "S7/AC-5: skill dataset counter separate from the agent's"; `evals.it.test.ts` — "S7/AC-5: (skill, id) dataset row" | 77c305a |
| S7/AC-6 | T14, T16, T19, T26 | `evals-skill.test.ts` — "S7/AC-6: owner options = agent + review skills; save for a skill; unknown skill → 400"; `TurnIntoEvalCase.test.tsx` — "S7/AC-6: owner choice shown only with skills, agent default" | 77c305a · d755b86 |
| S7/AC-7 | T15, T16, T19, T20, T24 | `evals-skill.test.ts` — "S7/AC-7: 202 running skill run for the host, background execution"; `SkillEvalsTab.test.tsx` — "S7/AC-7: Run all evals posts trials + host" | 77c305a · d755b86 |
| S7/AC-8 | T17, T18, T19 | `evals-skill.test.ts` — "S7/AC-8: host prompt/model/provider/strategy/repo-intel, ONLY this skill" | 77c305a |
| S7/AC-9 | T15, T16, T19 | `evals-skill.test.ts` — "S7/AC-9: snapshot keeps skill id/version/body + host id/name/version/config; later edits don't change the run" | 77c305a |
| S7/AC-10 | T19, T20, T24 | `evals-skill.test.ts` — "S7/AC-10: trials out of range / no confirmed cases / unknown host → 400 with reason, no run"; `SkillEvalsTab.test.tsx` — "S7/AC-10: reason shown" | 77c305a · d755b86 |
| S7/AC-11 | T15, T16, T19, T24 | `evals-skill.test.ts` — "S7/AC-11: second run for the skill → 409"; `evals.it.test.ts` — "S7/AC-11: one running per skill, agent runs unaffected" | 77c305a · d755b86 |
| S7/AC-12 | T18 | `evals-skill.test.ts` — "S7/AC-12: provider fails everywhere / deadline / skill deleted / host deleted → failed with fixed reason" | 77c305a |
| S7/AC-13 | T18 | `evals-skill.test.ts` — "S7/AC-13: done skill run stores SPEC-06 metrics" | 77c305a |
| S7/AC-14 | T19, T24 | `evals-skill.test.ts` — "S7/AC-14: skill dashboard latest + deltas"; `SkillEvalsTab.test.tsx` — "S7/AC-14: metric cards, — before first run" | 77c305a · d755b86 |
| S7/AC-15 | T19, T23, T24 | `RunHistoryTable.test.tsx` — "S7/AC-15: skill variant columns"; `SkillEvalsTab.test.tsx` — "S7/AC-15: dataset warning" | 77c305a · d755b86 |
| S7/AC-16 | T23, T24 | `SkillEvalsTab.test.tsx` — "S7/AC-16: running → polling, Run all evals disabled" | d755b86 |
| S7/AC-17 | T19, T24 | `evals-skill.test.ts` — "S7/AC-17: case check of a skill case uses the host + only this skill; accepted while a skill run runs"; `SkillEvalsTab.test.tsx` — "S7/AC-17: row Run sends the selected host" | 77c305a · d755b86 · afa97ff |
| S7/AC-18 | T19, T27 | `evals-skill.test.ts` — "S7/AC-18: overview.skills lists skills with ≥1 case"; `EvalOverview.test.tsx` — "S7/AC-18: Skills section links to the skill Evals tab" | 77c305a · d755b86 |
| S7/AC-19 | T17, T19, T24 | `evals-domain.test.ts` — "S7/AC-19: hosts A→Z, default = first with the skill effective, else first"; `SkillEvalsTab.test.tsx` — "S7/AC-19: labelled selector preselects the default" | 77c305a · d755b86 |
| S7/AC-20 | T17, T19 | `evals-skill.test.ts` — "S7/AC-20: globally disabled skill runs and is injected" | 77c305a |

Spec edge cases → coverage: S6 "case edited while its check runs" → S6/AC-52 test; "case deleted while its check runs"
→ T4 (FK cascade + `completeCheck` no-op) test "S6 edge: deleted case discards the result"; "repeated clicks" → S6/AC-50
+ S6/AC-55 tests; "several cases one by one" → S6/AC-55 test (other case not blocked); "result from a full run shows no
duration/cost" → S6/AC-51 format test. S7 "skill deleted" → T22 + S7/AC-12 test; "host deleted between runs" → S7/AC-9
test; "host disabled can host" → S7/AC-19 domain test; "skill edited / restored during run" → S7/AC-9 test; "same finding
twice, any owner" → S7/AC-6 test (existing case returned); "review without skills" → S7/AC-6 client test; long names →
T24 (truncate + title); many cases → existing order, no pagination (unchanged repository order).

## 2. Scope
- In scope: case-check API + storage + executor; case-check UI in the case row, Case Editor (edit = `CaseEditModal`, create
  = `CaseEditor` page) and the "Turn into eval case" dialog; skill-owned cases, skill dataset version, skill eval runs on a
  host agent, skill dashboard, owner choice, Skills section on `/evals`; promotion of the shared eval UI to
  `client/src/components/evals/`; `verify:l06` extension; `server/README.md` API map rows.
- Out of scope: Compare / Promote / trend for skill runs (S7 D4, D3); queueing; running unsaved drafts (S6 D10);
  mcp-server (no route it reads changes — `mcp-server/src/contracts/api.ts` has no eval schemas); the `evals/skills/`
  developer tooling; the S6 "Known limitations" fixes.

## 3. Context read
| Source | Key constraint / fact |
|---|---|
| `CLAUDE.md` | shared is copied server → client (`./scripts/check-shared.sh --fix`); commands per package; never `docker compose down -v` |
| `server/INSIGHTS.md:12` | fire-and-forget needs a rejection handler (`startRun` already does `.catch`, copy it for checks) |
| `server/INSIGHTS.md:13` | don't run prettier on server files; hand-format, 100 cols |
| `server/INSIGHTS.md:14` | skill restore points `skills.version` at a snapshot — record `skills.version` as is in the run snapshot (S7/AC-9 "history can show v4 then v2") |
| `server/INSIGHTS.md:16,32` | a skill reaches real prompts only if link enabled AND skill enabled (`effectiveSkills`); skills are not `<untrusted>`-wrapped by design |
| `server/INSIGHTS.md:33` | grep `vendor/shared/contracts/` before inventing a contract; same name in two files breaks the barrel (TS2308) |
| `server/INSIGHTS.md:48` | provider text never stored / shown: `runFailureReason(err)` → fixed sentence (reuse for checks, S6/AC-54) |
| `server/INSIGHTS.md:64` | `pnpm db:generate` hangs without a TTY on rename prompts — workaround `(while true; do printf '\r'; sleep 0.3; done) \| script -q /dev/null pnpm db:generate`, then read the SQL |
| `server/INSIGHTS.md:65` | testcontainers works from an agent even though `docker` CLI is blocked; `verify:l06` includes `evals.it` |
| `server/INSIGHTS.md:69` | terminal status write goes LAST (after results are stored) |
| `server/INSIGHTS.md:75` | every awaited model step races the remaining deadline (`raceDeadline`) — reuse for checks |
| `client/INSIGHTS.md:13` | a `role="status"` region must stay mounted and change text to be announced (S6/AC-50 "Running…") |
| `client/INSIGHTS.md:18,19` | query keys only in `lib/hooks/keys.ts`; UI imports `ApiError` from `@/lib/api-error` |
| `client/INSIGHTS.md:20,23` | a component used by two routes / by `components/` must live in `src/components/` (arch:check forbids cross-route imports) |
| `client/INSIGHTS.md:36` | use `userEvent.setup()` in tests |
| `client/INSIGHTS.md:40` | mutations sharing a `scope.id` run serially; queued `onMutate` runs at once |
| `client/INSIGHTS.md:46` | vendor `Toggle` takes `ariaLabel`, renders `role="switch"` + `aria-checked` — use it for "Run on save" |
| `client/INSIGHTS.md:48` | if formatting client files: `npx prettier --print-width 120 --object-wrap collapse <changed files>` only |
| `client/INSIGHTS.md:57` | client may only `import type` from `@devdigest/shared` — mirror values locally |
| `specs/eval-pipeline.md:101-116,146-159,242-265` | section G ACs, rev-2 edge cases, D8–D11, verified facts rev 2 |
| `specs/2026-12-15-skill-evals.md` (whole) | AC-1–AC-20, edge cases, D1–D7, verified facts |
| `server/src/db/schema/eval.ts:23-66` | `eval_cases.owner_kind` allows `skill`; no FK on `owner_id`; `updated_at` set by `updateCase` |
| `server/src/db/schema/eval.ts:68-106` | `eval_runs.agent_id` FK set null; partial unique `eval_runs_one_running_uq` on `agent_id` WHERE running; no skill columns |
| `server/src/db/schema/eval.ts:108-126` | `eval_run_results` has no cost / duration; no FK on `case_id` |
| `server/src/db/schema/eval.ts:128-144` | `eval_datasets` PK `(owner_kind, owner_id)` — a skill counter fits without schema change |
| `server/src/modules/evals/constants.ts:2,8-9,12-20` | 30-min deadline; `EVAL_OWNER_KIND = 'agent'` hard-coded; fixed messages |
| `server/src/modules/evals/repository/cases.repo.ts:39-52` | `lockOwner` (`eval:<ownerId>` advisory lock) and `bumpDataset` (uses `EVAL_OWNER_KIND`) |
| `server/src/modules/evals/repository/cases.repo.ts:117-130,264-307` | `listCases` / `datasetVersion` / `confirmedSnapshot` / `caseCounts` all filter `owner_kind = 'agent'` |
| `server/src/modules/evals/repository/cases.repo.ts:310-348` | `lastResults` = latest done run of the agent + `rollupLastResults`, cases edited after run start excluded |
| `server/src/modules/evals/repository/runs.repo.ts:66-95` | `createRunning` maps unique violation → `RunInProgressError` (pattern for checks / skill runs) |
| `server/src/modules/evals/repository/runs.repo.ts:152-158,200-244` | `agentIdOfRun`; `failOrphanedRuns`; `recentRuns` (workspace-wide, no owner filter); `latestDonePerAgent` |
| `server/src/modules/evals/run-executor.ts:51-177` | per case × trial: `contexts.build` (cached per case) → `reviewPullRequest` raced by deadline → pure `scoreTrial` after all calls; `now` injected (clock seam exists) |
| `server/src/modules/evals/run-executor.ts:82,103` | `agentId === null` → `MSG_AGENT_DELETED` (agent-only check today) |
| `server/src/modules/evals/service.ts:42-54,245-274` | `EvalsServiceDeps` (agents Pick, executor, git, log); `startRun` snapshot + fire-and-forget |
| `server/src/modules/evals/service.ts:128-157` | `resolveFinding` — status rules accepted → must_find/confirmed, dismissed → must_not_flag/draft |
| `server/src/modules/evals/service.ts:436-447` | `currentConfig` = agent fields + `effectiveSkills` |
| `server/src/modules/evals/helpers.ts:66-86,120-126` | `toRecord` hard-codes `owner_kind: 'agent'`; `runFailureReason` |
| `server/src/modules/evals/routes.ts:24-27,103-114` | `orEmpty` preprocess for null bodies; `attachValidation` → fixed 400 |
| `server/src/modules/evals/domain/last-results.ts:20-40` | `rollupLastResults` (pass = every trial passed) |
| `server/src/modules/evals/ports.ts:143-190` | `EvalsStore` port, `RunInProgressError`, `EvalRunExecutorPort` |
| `server/src/modules/reviews/context-builder.ts:29-38,90-109` | `BuildContextInput.agent {id, provider, repoIntel}`; explicit `skills` replaces the effective-skill lookup; project context resolved for `agent.id` + those skills |
| `server/src/db/schema/runs.ts:60-74` | `run_skills (run_id, skill_id, skill_version)` — co-occurrence; `reviews.run_id` links a review to its run (`server/src/db/schema/reviews.ts:20`) |
| `server/src/db/schema/skills.ts:32-33` | `skills.enabled`, `skills.version` |
| `server/src/modules/skills/repository.ts:213-219` | `deleteById` deletes the skill only (skill cases would be orphaned) |
| `server/src/modules/agents/repository.ts:316-332` | `linkedSkills` / `effectiveSkills` (link enabled AND skill enabled) |
| `server/src/platform/container.ts:77-108` | container exposes `agentsRepo`, `reviewRepo`, no skills repo → the evals repository reads `skills` / `agent_skills` / `run_skills` itself (it already reads `findings`, `pull_requests`, `repos`) |
| `server/src/vendor/shared/contracts/eval-ci.ts:36-130,155-289` | `EvalCaseLastResult` (`run_id` required), `EvalCaseRecord`, `EvalCasePreview`, `EvalRunStart`, `EvalRunSummary`, `EvalAgentDashboard`, `EvalOverview` |
| `server/package.json:15` | `verify:l06` = 5 named test files |
| `server/test/evals-service.test.ts:39-160` | `FakeStore implements EvalsStore` + `MockLLMProvider` pattern for model-free service tests |
| `server/test/evals.it.test.ts:1-18` | Docker-optional `describe.skip` pattern |
| `server/README.md:76,132-144` | eval API map rows to extend |
| `client/src/app/agents/[id]/_components/AgentEditor/_components/EvalsTab/EvalsTab.tsx:18-108` | tab layout: metrics, trials + Run all, polite status, alerts, cases, history |
| `…/EvalsTab/_components/CaseList/CaseList.tsx:22-108` | row: name + state badge, expected/got, sev·cat, file:range, Confirm/Edit/Delete |
| `…/EvalsTab/helpers.ts:3-28` | `caseState` (draft first), `expectedFindings`, `passingCount` (confirmed only), `hasRunning`, `severityCategory` |
| `…/CaseList/_components/CaseEditModal/CaseEditModal.tsx:14-80` | the edit dialog of a saved case (used as "Case Editor (edit)") |
| `client/src/app/evals/[agentId]/cases/new/_components/CaseEditor/CaseEditor.tsx:25-60` | create form, `useCreateEvalCase(agentId)`, server 400 → field errors, `onSaved` navigates back |
| `client/src/components/findings/FindingCard/_components/TurnIntoEvalCase/TurnIntoEvalCase.tsx:33-93` | preview modal, Save only, `saved` state |
| `client/src/lib/hooks/evals.ts:24-201` | polling via `refetchInterval`, invalidation on run settle, per-agent mutation scope |
| `client/src/lib/hooks/keys.ts:53-64` | eval query keys |
| `client/src/components/evals/RunHistoryTable/RunHistoryTable.tsx:12,29-66` | fixed `COLUMNS`, optional Compare selection |
| `client/src/app/skills/_components/SkillsView/constants.ts:4-11`, `SkillsView.tsx:37-41`, `SkillDetail.tsx:85-93` | detail tabs list + `?tab=` validation + tab switch |
| `client/src/app/evals/_components/EvalOverview/EvalOverview.tsx:34-106` | Agents + Recent runs sections |
| `client/src/components/run-cost/helpers.ts:6-16`, `client/src/lib/eval-format.ts:4-17` | `formatCost` / `NO_COST`; `EVAL_NA`, ratio formatting |
| `client/messages/en/eval.json:33-60` | unused keys `caseEditor.runCase`, `running`, `lastRunPassed`, `lastRunFailed` |
| `.claude/skills/pr-self-review/routing.json` | skill routing used for every task's Skills line |
| `.claude/skills/onion-architecture/SKILL.md` (preloaded) §3–4 | ORM only in repositories; routes call services only; pure rules in `domain/`; services get explicit deps |
| `.claude/skills/frontend-architecture/SKILL.md` (preloaded) §1–2, §7 | promote to `components/` on the second consumer; one-line `index.ts`; strings in messages; hooks in `lib/hooks/<domain>.ts` |
| `.claude/skills/drizzle-orm-patterns/SKILL.md:109-124` | transactions for multi-step writes; FK via arrow functions; index FKs |
| `.claude/skills/postgresql-table-design/SKILL.md:8-40` | FK columns are not auto-indexed; TEXT + CHECK for evolving statuses; TIMESTAMPTZ; DOUBLE PRECISION |
| `.claude/skills/fastify-best-practices/SKILL.md:69-75` | schema-first routes (validation + serialization) |
| `.claude/skills/zod/SKILL.md:22-100` | export schema + inferred type; `z.input` for defaulted bodies; nullable vs optional |
| `.claude/skills/typescript-expert/SKILL.md` | strict types, no `any` |
| `.claude/skills/react-best-practices/SKILL.md:37-62` | derive, don't store; colocate state; `useReducer` for related state |
| `.claude/skills/next-best-practices/SKILL.md:11-27` | file conventions / client boundaries for the new `/skills/[id]/cases/new` page |
| `.claude/skills/react-testing-library/SKILL.md:10-115` | few scenario tests per component: happy path, empty, error |
| `.claude/skills/security/SKILL.md:28-60` | no provider text / stack traces to the client; validate ownership (workspace scoping) on every id |
| `.claude/skills/ux-states-a11y/SKILL.md` (preloaded) | in-progress, error, empty states; polite status; icon buttons named; never colour-only |

## 4. Affected modules & contracts
- Shared schemas (`server/src/vendor/shared/contracts/eval-ci.ts`, then `./scripts/check-shared.sh --fix`):
  ```ts
  // G1 (SPEC-06 G)
  EvalCaseLastResult = z.object({
    source: z.enum(['run', 'check']),          // new
    run_id: z.string().nullable(),             // was required; null for a check
    pass, found, violated, got_findings, no_repo_context, error,   // unchanged
    duration_ms: z.number().int().nullable(),  // new — checks only
    cost_usd: z.number().nullable(),           // new — checks only, null = provider reported none
    started_at: z.string(),                    // new — run / check start (AC-52 "newer")
  });
  EvalCaseRecord = …extend({ check_running: z.boolean() });       // AC-50 (survives reload)
  EvalCaseCheckStart = z.object({ host_agent_id: z.string().uuid().optional() }); // body of POST /eval-cases/:id/check (G3 uses host)
  // G3 (SPEC-07)
  EvalOwnerOption = z.object({ kind: EvalOwnerKind, id: z.string(), name: z.string() });
  EvalCasePreview = …extend({ owner_options: z.array(EvalOwnerOption) });  // agent first, then the review's skills
  EvalCaseFromFinding = z.object({ owner_kind: EvalOwnerKind.default('agent'), owner_id: z.string().uuid().optional() });
  EvalRunSummary = …extend({
    owner_kind: EvalOwnerKind, skill_id: z.string().nullable(), skill_name: z.string().nullable(),
    skill_version: z.number().int().nullable(), host_agent_id: z.string().nullable(),
    host_agent_name: z.string().nullable(), host_agent_version: z.number().int().nullable(),
  });
  EvalSkillRunStart = EvalRunStart.extend({ host_agent_id: z.string().uuid() });   // + type EvalSkillRunStartBody = z.input<…>
  EvalHostOption = z.object({ id: z.string(), name: z.string() });
  EvalSkillDashboard = z.object({ skill_id, skill_name, cases_total, cases_confirmed, latest: EvalRunSummary.nullable(),
    deltas: EvalMetricDeltas.nullable(), runs: z.array(EvalRunSummary), dataset_warning: EvalDatasetWarning.nullable(),
    hosts: z.array(EvalHostOption), default_host_agent_id: z.string().nullable() });
  EvalOverviewSkill = z.object({ skill_id, skill_name, cases_total, cases_confirmed, latest: EvalRunSummary.nullable() });
  EvalOverview = …extend({ skills: z.array(EvalOverviewSkill) });
  ```
- API routes (new): `GET /eval-cases/:id` → `EvalCaseRecord`; `POST /eval-cases/:id/check` body `EvalCaseCheckStart`
  → `202 { id }` / 404 "Eval case not found" | "Agent not found" / 409 "Case run already in progress";
  `GET` · `POST /skills/:id/eval-cases` → `EvalCaseRecord[]` · `201 EvalCaseRecord`;
  `POST /skills/:id/eval-runs` body `EvalSkillRunStart` → `202 { id }` / 400 reason / 409 "Run already in progress";
  `GET /skills/:id/eval-dashboard` → `EvalSkillDashboard`.
  Changed: `GET /findings/:id/eval-case/preview` (+ `owner_options`); `POST /findings/:id/eval-case` (optional body
  `EvalCaseFromFinding`); `GET /evals/overview` (+ `skills`); `GET /eval-runs/:id` and run lists (+ owner/skill/host
  fields). `PATCH` / `DELETE /eval-cases/:id` work for skill cases (dataset of the case's own owner).
- DB tables: new `eval_case_checks` (migration A, G1); `eval_runs` + `owner_kind`, `skill_id`, `skill_version`,
  `host_agent_id`, `host_agent_name`, `host_agent_version` (migration B, G3). `eval_cases` / `eval_datasets` /
  `eval_run_results` unchanged.
- Client: `lib/hooks/evals.ts` (+ new hooks), `lib/hooks/keys.ts`, `lib/eval-format.ts`; shared eval UI promoted to
  `components/evals/` (`CaseList`, `CaseEditModal`, `MetricCards`, `CaseEditor`, `CaseCheckResult`, `case-helpers.ts`);
  AgentEditor `EvalsTab`; `/evals/[agentId]/cases/new`; new `/skills/[id]/cases/new`; Skills page `SkillEvalsTab`;
  `TurnIntoEvalCase`; `EvalOverview`; `messages/en/eval.json`, `messages/en/skills.json`.

## 4a. Technical decisions — all 12 recommended options confirmed by the user (2026-12-15)
| # | Decision (recommended) | Alternative | Why |
|---|---|---|---|
| TD1 | Case-check results in a **new table `eval_case_checks`** (one row per check; partial unique index on `case_id` WHERE `status='running'`; FK `case_id → eval_cases ON DELETE CASCADE`; on completion older finished checks of that case are deleted, so ≤ 1 finished + ≤ 1 running per case) | Columns on `eval_cases` (`check_status`, `check_result jsonb`, …) | Race-free 409 (S6/AC-55) by the same unique-index pattern as runs; deleting a case discards a running result for free (S6 edge); keeps `eval_cases.updated_at` (the "edited after start" rule, S6/AC-52) untouched by check writes; no history kept (D9) |
| TD2 | A check row freezes its **config + case snapshot** at start (jsonb) and the executor works only from it | Read the live agent/case when the background job starts | Same robustness as runs; "case edited during check → result stored but shown as never run" works by comparing `updated_at` with `started_at` |
| TD3 | "Newer" in S6/AC-52 = later **`started_at`** of the run vs the check (tie → check) | Compare finish times | The edited-after rule already uses start time; a long full run that started earlier measured an older case state |
| TD4 | Skill runs live in **`eval_runs`** with new columns `owner_kind ('agent'\|'skill', default 'agent')`, `skill_id` (FK skills, ON DELETE SET NULL), `skill_version`, `host_agent_id` (FK agents, SET NULL), `host_agent_name`, `host_agent_version`; **`agent_id` stays NULL** for skill runs; new partial unique index on `skill_id` WHERE running; index `(skill_id, started_at DESC, id DESC)` | (a) A separate `skill_eval_runs` table; (b) put the host in `agent_id` | (a) duplicates results/metrics/listing code; (b) would make a skill run block the host agent's own runs (`eval_runs_one_running_uq`) and leak into the agent's history, last results and dashboard. With `agent_id` NULL every existing agent query stays correct; only `recentRuns` / `latestDonePerAgent` add `owner_kind='agent'` |
| TD5 | The skill run snapshot = `config_snapshot` (`EvalConfigSnapshot` with host prompt/provider/model/strategy/repo_intel and `skills: [this skill]`) + the columns of TD4 | A separate `host_snapshot` jsonb | Reuses the existing parsed snapshot path of the executor; name/version as columns are cheap to list |
| TD6 | **Two migrations**: A (`eval_case_checks`, G1) and B (`eval_runs` skill columns, G3), each generated with `pnpm db:generate` | One migration for both | Each group is committable and green on its own |
| TD7 | "Case Editor (edit)" of S6/AC-59/60 = the existing **`CaseEditModal`**; "Case Editor" create = the `CaseEditor` page; "Run on save" in both and in the dialog | Merge create and edit into one Case Editor page | Smallest change that meets the ACs; merging is a separate refactor |
| TD8 | Skill case check (`POST /eval-cases/:id/check` on a skill case): body `host_agent_id` optional; when omitted (e.g. from "Turn into eval case") the server picks the S7/AC-19 default host; a missing / unknown host agent → 404 "Agent not found" (S6/AC-61) | Make it required and add a host selector to the dialog | The dialog has no host selector in the spec; the default rule is already defined |
| TD9 | Host default (S7/AC-19) computed **on the server** (`EvalSkillDashboard.hosts` A→Z, `default_host_agent_id`); "has this skill ticked and enabled" = in that agent's effective set (link `enabled` AND skill `enabled`), i.e. a globally disabled skill falls back to the first agent | Compute on the client from `useAgents` + `skill.agent_names` | One copy of the rule, testable in `domain/` |
| TD10 | Skill deletion: `SkillsRepository.deleteById` also deletes the skill's `eval_cases` and its `eval_datasets` row in the same transaction; its runs stay (skill_id → NULL) and are no longer reachable from any page | DB trigger; or leave orphans as agent cases do today | Spec edge "cases go with it"; runs kept so a running run can end `failed` (S7/AC-12) instead of vanishing |
| TD11 | Eval Dashboard "Recent runs" and run-all stay **agent-only** (filter `owner_kind='agent'`) | Show skill runs in Recent runs too | S7/AC-18 asks only for a Skills section; keeps S6/AC-32 output unchanged |
| TD12 | Advisory-lock key becomes `eval:<owner_kind>:<owner_id>` | Keep `eval:<owner_id>` | Explicit; uuids would not collide anyway — cosmetic |

## 5. Tasks

### G1 — SPEC-06 G backend (case check) [server + shared]

### T1 [shared] Case-check contracts
- Files: `server/src/vendor/shared/contracts/eval-ci.ts` (edit); `client/src/vendor/shared/**` (synced by script)
- Change: extend `EvalCaseLastResult` (`source`, nullable `run_id`, `duration_ms`, `cost_usd`, `started_at`), add
  `EvalCaseRecord.check_running`, add `EvalCaseCheckStart` (+ inferred types) as in section 4. Run
  `./scripts/check-shared.sh --fix`. Fix every server compile break this causes (`helpers.ts` `toRecord` gets a
  `checkRunning` arg; `domain/last-results.ts` fills `source: 'run'`, `duration_ms: null`, `cost_usd: null`,
  `started_at`), and client test fixtures (`client/src/components/evals/test-utils.tsx`).
- AC: S6/AC-50, S6/AC-51, S6/AC-52 (enabler)
- Skills: zod (→ `references/object-optional-vs-nullable.md`, `references/type-input-vs-output.md`), typescript-expert
- Depends on: —
- Acceptance: both copies identical; server and client typecheck.
- Tests by: implementer (covered via T7 / `test/shared-copy.test.ts`)
- Verify: `./scripts/agent-check.sh shared` · `./scripts/agent-check.sh server typecheck` · `./scripts/agent-check.sh client typecheck`

### T2 [server] Table `eval_case_checks` + migration A
- Files: `server/src/db/schema/eval.ts` (edit), `server/src/db/migrations/0025_*.sql` + `meta/*` (new, generated)
- Change: table per TD1: `id uuid pk`, `workspace_id` (FK workspaces cascade), `case_id` (FK `eval_cases.id` cascade),
  `agent_id` (FK agents SET NULL — owner agent, or host for skill cases), `status text` CHECK
  `('running','done','failed')`, `config_snapshot jsonb not null`, `case_snapshot jsonb not null`, `pass boolean`,
  `found boolean`, `violated boolean`, `got_findings integer`, `actual_findings jsonb`, `dropped jsonb`,
  `no_repo_context boolean not null default false`, `error text`, `cost_usd double precision`, `duration_ms integer`,
  `started_at timestamptz default now() not null`, `finished_at timestamptz`. Indexes: unique `(case_id)` WHERE running;
  `(case_id, started_at desc)`; `(agent_id)`; `(workspace_id)`. Generate with `pnpm db:generate` (TTY workaround
  `server/INSIGHTS.md:64`), read the SQL. **DB migration — planned.**
- AC: S6/AC-55 (race-free guard), S6/AC-56 (separate from `eval_runs` lock), S6/AC-53 (no `eval_runs` row)
- Skills: postgresql-table-design, drizzle-orm-patterns (→ `references/migrations.md`, `references/schema-definition.md`), onion-architecture, typescript-expert, security
- Depends on: —
- Acceptance: migration applies on a fresh DB (`evals.it` boot); no change to existing tables.
- Tests by: implementer (`evals.it.test.ts` "S6/AC-55: unique running index" in T7)
- Verify: `./scripts/agent-check.sh server typecheck`

### T3 [server] Pure rules: last result pick + check outcome
- Files: `server/src/modules/evals/domain/last-results.ts` (edit), `server/src/modules/evals/domain/case-check.ts` (new)
- Change: `pickLastResult(fromRun, fromCheck, caseUpdatedAt)` — each candidate `{ result, startedAt } | null`; drop a
  candidate whose `startedAt < caseUpdatedAt` (edited after it started → never run); return the later `startedAt`
  (tie → check) (TD3). `checkOutcome(snapshotCase, perCase: CaseTrialInput, durationMs, costUsd)` → an
  `EvalCaseLastResult`-shaped value using `scoreTrial([case], [perCase])` (S6/AC-20/21 rules unchanged; 1 trial).
  `failedCheck(reason, startedAt, durationMs)` → pass false, got 0, error = reason. No I/O.
- AC: S6/AC-51, S6/AC-52, S6/AC-54
- Skills: onion-architecture, typescript-expert, security
- Depends on: T1
- Acceptance: deterministic; no imports of LLM / DB code.
- Tests by: implementer — `server/test/evals-domain.test.ts`: "S6/AC-52: check newer than run wins / run newer wins /
  tie → check / edited after both → null"; "S6/AC-51: check outcome counts got findings and keeps duration + cost"
- Verify: `./scripts/agent-check.sh server test related server/src/modules/evals/domain/last-results.ts server/src/modules/evals/domain/case-check.ts`

### T4 [server] Repository: checks + merged last results
- Files: `server/src/modules/evals/repository/checks.repo.ts` (new), `server/src/modules/evals/repository/cases.repo.ts` (edit), `server/src/modules/evals/repository.ts` (edit), `server/src/modules/evals/ports.ts` (edit)
- Change: port + repo methods: `createCheck(workspaceId, {caseId, agentId, config, case})` (unique violation →
  `CaseCheckInProgressError`), `getExecutionCheck(id)` (zod-parse both snapshots; malformed → throw),
  `checkAgentAlive(id)` (agent_id not null), `completeCheck(id, outcome)` (one tx: update WHERE status running; then
  delete older finished checks of the case; terminal write semantics per `server/INSIGHTS.md:69`; no-op if the case
  was deleted), `failCheck(id, reason, durationMs)`, `failOrphanedChecks()`, `runningCheckIds(caseIds)`.
  `lastResults` returns the merged map: latest done run rollup (existing) + latest finished check per case, via
  `pickLastResult`. `getCase` / `listCases` consumers get `check_running`. Workspace scoping on every query.
- AC: S6/AC-50, S6/AC-52, S6/AC-53, S6/AC-55
- Skills: onion-architecture (→ `references/drizzle.md`), drizzle-orm-patterns (→ `references/transactions.md`), typescript-expert, security, zod
- Depends on: T2, T3
- Acceptance: a check never writes `eval_runs` / `eval_datasets`; deleted case → completion is a no-op.
- Tests by: implementer — `evals.it.test.ts` (T7)
- Verify: `./scripts/agent-check.sh server typecheck` · `./scripts/agent-check.sh server arch`

### T5 [server] Executor: shared one-case review + case-check execution
- Files: `server/src/modules/evals/run-executor.ts` (edit), `server/src/modules/evals/constants.ts` (edit)
- Change: extract the per-case body (context build → `reviewPullRequest` with PR description / intent → grounded +
  dropped + cost) into one private `reviewCase(...)` used by full runs and by a new `executeCheck(checkId)` on the same
  executor (port `EvalRunExecutorPort` gets `executeCheck`). `executeCheck` never throws; 1 trial; measures duration
  with the injected `now()` (clock seam exists, `run-executor.ts:57`); races context build and model call against
  `EVAL_RUN_DEADLINE_MS` (`raceDeadline`); checks `checkAgentAlive` before the model call and before the terminal
  write; failure reasons only `runFailureReason(err)` / `MSG_DEADLINE` / `MSG_AGENT_DELETED` (S6/AC-54 "the fixed
  reason of AC-16"). Full-run behaviour unchanged (existing tests stay green).
  External I/O fixed here: one LLM call per check; per-call timeouts as in reviews; overall deadline 30 min → check
  `failed` with `MSG_DEADLINE`; no pagination; the late result is dropped.
- AC: S6/AC-49, S6/AC-51, S6/AC-54
- Skills: onion-architecture, typescript-expert, security
- Depends on: T4
- Acceptance: same context rules as full runs (S6/AC-14); no provider text stored.
- Tests by: implementer — `server/test/evals-case-check.test.ts` (T7)
- Verify: `./scripts/agent-check.sh server test related server/src/modules/evals/run-executor.ts`

### T6 [server] Service + routes: start / read a case check
- Files: `server/src/modules/evals/service.ts` (edit), `server/src/modules/evals/routes.ts` (edit), `server/src/modules/evals/constants.ts` (edit), `server/src/modules/evals/helpers.ts` (edit), `server/README.md` (edit: API map rows + mermaid label)
- Change: `startCaseCheck(workspaceId, caseId, body)`: case → 404 "Eval case not found"; owner agent (agent case) →
  404 "Agent not found"; config = `currentConfig(agent)` (current config, effective skills — S6/AC-49); drafts allowed
  (S6/AC-57); `createCheck` → `CaseCheckInProgressError` → 409 `MSG_CASE_RUN_IN_PROGRESS = 'Case run already in
  progress'`; fire-and-forget `executor.executeCheck` with `.catch` log (no JobRunner). No interaction with the
  per-agent run lock (S6/AC-56). `getCaseRecord(workspaceId, id)` → `EvalCaseRecord` with merged last result +
  `check_running`. `listCases` includes `check_running`. Boot sweep also fails orphaned checks
  (`MSG_SERVER_RESTARTED`). Routes: `GET /eval-cases/:id`, `POST /eval-cases/:id/check` (body `orEmpty(EvalCaseCheckStart)`,
  `attachValidation` → 400, response `202 { id }`). The skill branch of the body is wired in T20.
- AC: S6/AC-49, S6/AC-50, S6/AC-53, S6/AC-55, S6/AC-56, S6/AC-57, S6/AC-61
- Skills: onion-architecture (→ `references/fastify.md`), fastify-best-practices (→ `rules/routes.md`, `rules/schemas.md`), zod, typescript-expert, security
- Depends on: T5
- Acceptance: routes call the service only; 202 / 404 / 409 texts exactly as in the spec.
- Tests by: implementer (T7)
- Verify: `./scripts/agent-check.sh server` (typecheck · lint · unit · arch)

### T7 [server] Model-free tests + `verify:l06`
- Files: `server/test/evals-case-check.test.ts` (new), `server/test/evals-domain.test.ts` (edit), `server/test/evals-service.test.ts` (edit: `FakeStore` implements the new port methods), `server/test/evals.it.test.ts` (edit), `server/package.json` (edit `verify:l06`)
- Change: write the AC tests of section 1a for S6/AC-49–57, 61 with `FakeStore` + `MockLLMProvider` (no model call,
  no key); deadline via `vi.useFakeTimers()` + injected `now` (existing pattern `evals-service.test.ts:396`).
  `evals.it`: migration A applies; `POST /eval-cases/:id/check` → 202, polling `GET /eval-cases/:id` until
  `check_running=false`; second POST while running → 409; list shows the newer result; no `eval_runs` row; deleted case
  discards the result. Add `test/evals-case-check.test.ts` to `verify:l06`.
- AC: S6/AC-49–S6/AC-57, S6/AC-61 (+ S6/AC-41 copy test still green)
- Skills: typescript-expert
- Depends on: T6
- Acceptance: `cd server && pnpm verify:l06` green, no API key needed.
- Tests by: implementer
- Verify: `./scripts/agent-check.sh server` · `cd server && pnpm verify:l06`

**G1 checkpoint:** `./scripts/agent-check.sh shared` · `./scripts/agent-check.sh server` · `cd server && pnpm verify:l06`.

### G2 — SPEC-06 G client (case check UI) [client]

### T8 [client] Promote the shared eval UI to `components/evals/` (no behaviour change)
- Files: move `client/src/app/agents/[id]/_components/AgentEditor/_components/EvalsTab/_components/{CaseList,MetricCards}/**`
  and `…/CaseList/_components/CaseEditModal/**` → `client/src/components/evals/{CaseList,MetricCards,CaseEditModal}/`;
  `…/EvalsTab/helpers.ts` (+ test) → `client/src/components/evals/case-helpers.ts` (+ `case-helpers.test.ts`);
  `client/src/app/evals/[agentId]/cases/new/_components/CaseEditor/**` → `client/src/components/evals/CaseEditor/`;
  update imports in `EvalsTab.tsx`, `/evals/[agentId]/cases/new/page.tsx`; one-line `index.ts` per folder, e.g.
  `export { CaseList } from "./CaseList";`
- Change: `git mv` + import fixes only (enabler: S7 tab and `TurnIntoEvalCase` in `components/` must reuse them;
  `client/INSIGHTS.md:20,23`). `CaseEditor` gets an `owner: { kind: "agent" | "skill"; id: string }` prop now
  (agent call sites pass `{ kind: "agent", id: agentId }`); the skill branch of its hook is added in T25.
- AC: enabler for S7/AC-1, S7/AC-3, S6/AC-58
- Skills: frontend-architecture (→ `references/examples.md`), react-best-practices, next-best-practices, security, react-testing-library
- Depends on: G1
- Acceptance: all moved tests pass unchanged; `arch:check` green; no new `export *`.
- Tests by: implementer (moved tests)
- Verify: `./scripts/agent-check.sh client`

### T9 [client] Hooks, keys and the result-line format
- Files: `client/src/lib/hooks/evals.ts` (edit), `client/src/lib/hooks/keys.ts` (edit), `client/src/lib/hooks/evals.test.tsx` (edit), `client/src/lib/eval-format.ts` (edit), `client/src/lib/eval-format.test.ts` (edit)
- Change: key `evalCase(id)`; `useEvalCase(id)` (GET `/eval-cases/:id`, polls `EVAL_POLL_MS` while `check_running`);
  `useEvalCases` polls while any case `check_running` and invalidates cases on settle; `useRunEvalCase()` mutation
  POST `/eval-cases/:id/check` with `scope: { id: "eval-check:<caseId>" }`, invalidates the case + lists on success and
  on error (409 must show the running state). Pure `caseCheckLine(lastResult, kind)` → `{ status: "passed"|"failed",
  expected, got, duration: "1.8s"|null, cost: "$0.02"|"—"|null }` (duration one decimal; cost via `formatCost`, "—"
  when null; both null for `source: "run"`).
- AC: S6/AC-50, S6/AC-51
- Skills: frontend-architecture, react-best-practices, security, react-testing-library
- Depends on: T8
- Acceptance: no inline query keys; no component calls `api`.
- Tests by: implementer — "S6/AC-51: …1.8s · $0.02 / — / run result has no duration+cost"; "S6/AC-50: useEvalCase polls while check_running"
- Verify: `./scripts/agent-check.sh client test related client/src/lib/hooks/evals.ts client/src/lib/eval-format.ts`

### T10 [client] `CaseCheckResult` + Run action in the case row
- Files: `client/src/components/evals/CaseCheckResult/{CaseCheckResult.tsx,index.ts,styles.ts}` (new), `client/src/components/evals/CaseList/CaseList.tsx` (edit), `CaseList.test.tsx` (edit), `client/messages/en/eval.json` (edit)
- Change: `CaseCheckResult` renders "Last run passed|failed · expected N finding(s), got M · 1.8s · $0.02" (or the
  failure reason as text, or "never run"), status as text + icon (not colour-only). `CaseList` gets props
  `onRun(caseId)` / `runError` handled internally via `useRunEvalCase`, optional `hostAgentId` (passed in the body for
  skill cases, T24); each row (draft included) has a "Run" icon button named "Run <case>"; disabled + loading with
  "Running…" while `check_running` or the mutation is pending; an always-mounted `role="status"` region announces
  "Running…" (`client/INSIGHTS.md:13`); a 404/409 `ApiError` message shows next to that row's control (S6/AC-61).
  Draft rows keep the draft badge and also show their check result (S6/AC-57).
- AC: S6/AC-29 (rev 2), S6/AC-49, S6/AC-50, S6/AC-51, S6/AC-57, S6/AC-61
- Skills: frontend-architecture, react-best-practices, security, react-testing-library; ux-states-a11y
- Depends on: T9
- Acceptance: keyboard reachable; icon button names; result line exact text.
- Tests by: implementer — CaseList cases listed in 1a
- Verify: `./scripts/agent-check.sh client test related client/src/components/evals/CaseList/CaseList.tsx client/src/components/evals/CaseCheckResult/CaseCheckResult.tsx`

### T11 [client] Case Editor (edit) — last result, Run case, Run on save
- Files: `client/src/components/evals/CaseEditModal/CaseEditModal.tsx` (edit), `CaseEditModal.test.tsx` (new), `client/messages/en/eval.json` (edit)
- Change: shows `CaseCheckResult` from `useEvalCase(evalCase.id)` (live while running), a "Run case" button
  (disabled + "Running…" while running; 404 text next to it), and a "Run on save" `Toggle` (`ariaLabel`, default off,
  local state only — reset each open). Save success with the toggle on → `useRunEvalCase` for that case.
- AC: S6/AC-50, S6/AC-51, S6/AC-59, S6/AC-60, S6/AC-61
- Skills: frontend-architecture, react-best-practices, security, react-testing-library; ux-states-a11y
- Depends on: T10
- Acceptance: toggle off on every open; no request before the user acts.
- Tests by: implementer — "S6/AC-60", "S6/AC-59 (edit)", "S6/AC-51 (modal)"
- Verify: `./scripts/agent-check.sh client test related client/src/components/evals/CaseEditModal/CaseEditModal.tsx`

### T12 [client] Case Editor (create) — Run on save
- Files: `client/src/components/evals/CaseEditor/CaseEditor.tsx` (edit), `CaseEditor.test.tsx` (edit), `client/messages/en/eval.json` (edit)
- Change: "Run on save" `Toggle` (off on mount, not persisted); on a successful save with it on, start
  `useRunEvalCase` for the returned case id, then call `onSaved` (the row shows "Running…" via `check_running`).
- AC: S6/AC-59
- Skills: frontend-architecture, react-best-practices, security, react-testing-library
- Depends on: T10
- Acceptance: a failed save starts nothing.
- Tests by: implementer — "S6/AC-59 (create)"
- Verify: `./scripts/agent-check.sh client test related client/src/components/evals/CaseEditor/CaseEditor.tsx`

### T13 [client] "Turn into eval case" — Run case after Save, Run on save, result in the dialog
- Files: `client/src/components/findings/FindingCard/_components/TurnIntoEvalCase/TurnIntoEvalCase.tsx` (edit), `TurnIntoEvalCase.test.tsx` (edit), `client/messages/en/eval.json` (edit)
- Change: keep the saved record from the POST response (200 existing or 201 new); after save show "Run case"
  (never before) and `CaseCheckResult` fed by `useEvalCase(saved.id)`; dialog stays open while running; "Run on save"
  `Toggle` before saving (off on open). Errors next to the control.
- AC: S6/AC-50, S6/AC-51, S6/AC-58, S6/AC-59
- Skills: frontend-architecture, react-best-practices, security, react-testing-library; ux-states-a11y
- Depends on: T10
- Acceptance: as 1a.
- Tests by: implementer — "S6/AC-58", "S6/AC-59 (dialog)"
- Verify: `./scripts/agent-check.sh client test related client/src/components/findings/FindingCard/_components/TurnIntoEvalCase/TurnIntoEvalCase.tsx`

**G2 checkpoint:** `./scripts/agent-check.sh client`.

### G3 — SPEC-07 backend (skill evals) [server + shared]

### T14 [shared] Skill-eval contracts
- Files: `server/src/vendor/shared/contracts/eval-ci.ts` (edit), client copy via `./scripts/check-shared.sh --fix`
- Change: add `EvalOwnerOption`, `EvalCaseFromFinding`, `EvalSkillRunStart` (+ `EvalSkillRunStartBody`),
  `EvalHostOption`, `EvalSkillDashboard`, `EvalOverviewSkill`; extend `EvalCasePreview.owner_options`,
  `EvalRunSummary` owner/skill/host fields, `EvalOverview.skills` (section 4). Grep the barrel for name clashes first
  (`server/INSIGHTS.md:33`). Fix compile breaks (`toSummary`, test fixtures `components/evals/test-utils.tsx`).
- AC: S7/AC-6, S7/AC-7, S7/AC-9, S7/AC-14, S7/AC-15, S7/AC-18, S7/AC-19 (enabler)
- Skills: zod (→ `references/object-extend-for-composition.md`, `references/type-input-vs-output.md`), typescript-expert
- Depends on: G2
- Acceptance: copies identical; server + client typecheck.
- Tests by: implementer (shared-copy test)
- Verify: `./scripts/agent-check.sh shared` · `./scripts/agent-check.sh server typecheck` · `./scripts/agent-check.sh client typecheck`

### T15 [server] `eval_runs` skill owner columns + migration B
- Files: `server/src/db/schema/eval.ts` (edit), `server/src/db/migrations/0026_*.sql` + `meta/*` (new)
- Change: per TD4: `owner_kind text not null default 'agent'` + CHECK `('agent','skill')`, `skill_id uuid` FK skills
  SET NULL, `skill_version integer`, `host_agent_id uuid` FK agents SET NULL, `host_agent_name text`,
  `host_agent_version integer`; partial unique `eval_runs_one_running_skill_uq (skill_id) WHERE status='running'`;
  index `(skill_id, started_at desc, id desc)`; index `(host_agent_id)`. Existing rows get `owner_kind='agent'`.
  **DB migration — planned.**
- AC: S7/AC-7, S7/AC-9, S7/AC-11
- Skills: postgresql-table-design, drizzle-orm-patterns (→ `references/migrations.md`), onion-architecture, typescript-expert, security
- Depends on: T14
- Acceptance: SPEC-06 run tests unchanged and green.
- Tests by: implementer (`evals.it` in T22)
- Verify: `./scripts/agent-check.sh server typecheck`

### T16 [server] Repository: owner-generic cases/datasets + skill runs + skill lookups
- Files: `server/src/modules/evals/repository/cases.repo.ts`, `repository/runs.repo.ts`, `repository/skills.repo.ts` (new), `repository.ts`, `ports.ts`, `constants.ts` (edit)
- Change: introduce `EvalOwner = { kind: 'agent' | 'skill'; id: string }`; `StoredCase.ownerKind`; `listCases`,
  `createCase`, `createFromFinding`, `datasetVersion`, `confirmedSnapshot`, `caseCounts(workspaceId, kind)`,
  `lastResults(workspaceId, owner)` take the owner; `bumpDataset` / `lockOwner` use the row's / input's kind (TD12);
  `updateCase` / `deleteCase` bump the case's own owner (S7/AC-4/5). Remove `EVAL_OWNER_KIND`. Runs:
  `createRunning` writes owner/skill/host columns (unique violation on either index → `RunInProgressError`);
  `getExecutionRun` returns `ownerKind`, `skillId`, `hostAgentId`; `runOwnersAlive(runId)` →
  `{ ok } | { reason: 'agent' | 'skill' | 'host' }` (replaces `agentIdOfRun`); `listRuns(owner)`; `latestDonePerSkill`;
  `recentRuns` and `latestDonePerAgent` filter `owner_kind='agent'` (TD11); `toSummary` fills the new fields
  (skill name via LEFT JOIN skills). Skill lookups (`skills.repo.ts`): `getSkill(workspaceId, id)` → `{ id, name, body,
  version, enabled }`; `reviewSkills(workspaceId, findingId)` (findings → reviews.run_id → run_skills → skills, name
  order); `hostCandidates(workspaceId, skillId)` → agents `{ id, name, version, hasSkillEffective }`; `skillsWithCases`.
  Workspace scoping in every query.
- AC: S7/AC-3, S7/AC-4, S7/AC-5, S7/AC-6, S7/AC-7, S7/AC-9, S7/AC-11, S7/AC-14, S7/AC-18, S7/AC-19
- Skills: onion-architecture (→ `references/drizzle.md`), drizzle-orm-patterns (→ `references/queries-joins-aggregations.md`, `references/transactions.md`), typescript-expert, security, zod
- Depends on: T15
- Acceptance: agent-owned behaviour of SPEC-06 unchanged (existing service + it tests green).
- Tests by: implementer (T22)
- Verify: `./scripts/agent-check.sh server typecheck` · `./scripts/agent-check.sh server arch`

### T17 [server] Pure rules: host default + skill config
- Files: `server/src/modules/evals/domain/skill-host.ts` (new)
- Change: `hostOptions(candidates)` → A→Z by name (`localeCompare`, then id); `defaultHost(options, candidates)` →
  first with the skill in its effective set (TD9), else first, else null. `skillRunConfig(host, skill)` →
  `EvalConfigSnapshot` with host prompt/provider/model/strategy/repo_intel and `skills: [{ id, name, body }]` — ignores
  `skill.enabled` (S7/AC-20) and the host's own skills (S7/AC-8).
- AC: S7/AC-8, S7/AC-19, S7/AC-20
- Skills: onion-architecture, typescript-expert, security
- Depends on: T14
- Acceptance: pure, no I/O.
- Tests by: implementer — `evals-domain.test.ts` "S7/AC-19 …", "S7/AC-8/AC-20: config = host + only this skill, disabled skill kept"
- Verify: `./scripts/agent-check.sh server test related server/src/modules/evals/domain/skill-host.ts`

### T18 [server] Executor: owner-aware runs and checks
- Files: `server/src/modules/evals/run-executor.ts` (edit), `server/src/modules/evals/constants.ts` (edit)
- Change: the context-builder `agent` = `{ id: ownerKind === 'agent' ? agentId : hostAgentId, provider, repoIntel }`
  from the snapshot; skills always from the snapshot (`run.config.skills`). Replace the agent-only check by
  `runOwnersAlive`: fixed reasons `MSG_AGENT_DELETED`, `MSG_SKILL_DELETED = 'Skill was deleted'`,
  `MSG_HOST_DELETED = 'Host agent was deleted'` (S7/AC-12). Checks of skill cases use their host (`agent_id` of the
  check row) and the skill's existence. Scoring unchanged (S7/AC-13).
- AC: S7/AC-8, S7/AC-12, S7/AC-13, S7/AC-17
- Skills: onion-architecture, typescript-expert, security
- Depends on: T16, T17
- Acceptance: SPEC-06 run tests unchanged.
- Tests by: implementer (T22)
- Verify: `./scripts/agent-check.sh server test related server/src/modules/evals/run-executor.ts`

### T19 [server] Service: skill cases, owner choice, skill runs, dashboards, skill case checks
- Files: `server/src/modules/evals/service.ts` (edit), `server/src/modules/evals/helpers.ts` (edit)
- Change:
  - `listSkillCases`, `createSkillCaseFromEditor` (same validation + 400 as S6/AC-8/9, owner skill, confirmed);
    `requireSkill` → 404 "Skill not found".
  - `preview` adds `owner_options` (agent first, then `reviewSkills`); `createFromFinding(…, choice)`: default agent;
    `owner_kind: 'skill'` requires `owner_id` ∈ options else 400 "Choose the agent or a skill of this review";
    same kind/status rules; existing case returned whatever owner (S6/AC-48).
  - `startSkillRun(workspaceId, skillId, { trials, host_agent_id })`: skill → 404; host not in workspace → 400 "Host
    agent not found"; no confirmed cases → 400 `MSG_NO_CASES`; config = `skillRunConfig`; store skill version +
    host id/name/version; 409 `MSG_RUN_IN_PROGRESS`; fire-and-forget as `startRun`. Disabled skill accepted (S7/AC-20).
  - `skillDashboard` → `EvalSkillDashboard` (latest done + deltas via `deltas`, runs newest first,
    `datasetWarning(runs)`, `hosts`, `default_host_agent_id`).
  - `overview` adds `skills` (skills with ≥ 1 case, latest done skill run).
  - `startCaseCheck` for a skill case (TD8): host = body `host_agent_id` or `defaultHost`; none / unknown → 404 "Agent
    not found"; config = `skillRunConfig`; accepted while a skill run is running (S7/AC-17 / S6/AC-56).
  - `listCases` / `getCaseRecord` for skill cases use `lastResults({ kind: 'skill', id })`; `toRecord` sets
    `owner_kind` from the case.
- AC: S7/AC-3, S7/AC-4, S7/AC-6, S7/AC-7, S7/AC-9, S7/AC-10, S7/AC-11, S7/AC-14, S7/AC-15, S7/AC-17, S7/AC-18, S7/AC-19, S7/AC-20
- Skills: onion-architecture, typescript-expert, security
- Depends on: T18
- Acceptance: services receive only the deps they use (`agents` Pick unchanged; skill reads through the store).
- Tests by: implementer (T22)
- Verify: `./scripts/agent-check.sh server typecheck`

### T20 [server] Routes + API map
- Files: `server/src/modules/evals/routes.ts` (edit), `server/src/modules/evals/helpers.ts` (edit), `server/README.md` (edit)
- Change: `GET` · `POST /skills/:id/eval-cases` (POST like the agent route, `attachValidation`), `POST
  /skills/:id/eval-runs` (body `orEmpty(EvalSkillRunStart)`; validation error → 400 with the field's reason: trials →
  `MSG_BAD_TRIALS`, host → "Select a host agent"), `GET /skills/:id/eval-dashboard`; `POST /findings/:id/eval-case`
  body `orEmpty(EvalCaseFromFinding)`; `POST /eval-cases/:id/check` passes `host_agent_id`. README rows + mermaid label.
- AC: S7/AC-3, S7/AC-6, S7/AC-7, S7/AC-10, S7/AC-14, S7/AC-17
- Skills: onion-architecture (→ `references/fastify.md`), fastify-best-practices (→ `rules/routes.md`, `rules/schemas.md`), zod, typescript-expert, security
- Depends on: T19
- Acceptance: response schemas on every route; routes call the service only.
- Tests by: implementer (T22)
- Verify: `./scripts/agent-check.sh server`

### T21 [server] Skill deletion removes its cases
- Files: `server/src/modules/skills/repository.ts` (edit)
- Change: `deleteById` in one transaction deletes `eval_cases` WHERE `owner_kind='skill' AND owner_id=id` and the
  `eval_datasets` row, then the skill (TD10). Runs keep their snapshot (skill_id → NULL by FK).
- AC: spec edge "Skill deleted → its cases and runs go with it"; enabler for S7/AC-12
- Skills: onion-architecture, drizzle-orm-patterns (→ `references/transactions.md`), typescript-expert, security
- Depends on: T15
- Acceptance: deleting a skill leaves no skill-owned case rows.
- Tests by: implementer — `evals.it` "S7 edge: deleting a skill deletes its cases; a running run ends failed 'Skill was deleted'"
- Verify: `./scripts/agent-check.sh server typecheck`

### T22 [server] Model-free tests + `verify:l06`
- Files: `server/test/evals-skill.test.ts` (new), `server/test/evals-domain.test.ts` (edit), `server/test/evals-service.test.ts` (edit `FakeStore`), `server/test/evals-case-check.test.ts` (edit), `server/test/evals.it.test.ts` (edit), `server/package.json` (edit `verify:l06`)
- Change: S7 tests of section 1a with `FakeStore` + `MockLLMProvider` (assert built context skills = [this skill],
  `systemPrompt` / `model` = host's; disabled skill runs; snapshot unchanged after editing skill/host/cases; 409;
  400 reasons; deleted skill/host → failed reasons; overview.skills; owner choice). `evals.it`: migration B; skill
  routes over HTTP; one running per skill does not block the host agent's own run; separate dataset row. Add
  `test/evals-skill.test.ts` to `verify:l06`.
- AC: S7/AC-3–S7/AC-14, S7/AC-17–S7/AC-20 (server side)
- Skills: typescript-expert
- Depends on: T20, T21
- Acceptance: `pnpm verify:l06` green, no model call, no key.
- Tests by: implementer
- Verify: `./scripts/agent-check.sh server` · `cd server && pnpm verify:l06`

**G3 checkpoint:** `./scripts/agent-check.sh shared` · `./scripts/agent-check.sh server` · `cd server && pnpm verify:l06`.

### G4 — SPEC-07 client (skill evals UI) [client]

### T23 [client] Skill eval hooks + RunHistoryTable skill variant
- Files: `client/src/lib/hooks/evals.ts`, `client/src/lib/hooks/keys.ts`, `client/src/lib/hooks/evals.test.tsx`, `client/src/components/evals/RunHistoryTable/RunHistoryTable.tsx` (+ test, `client/messages/en/eval.json`)
- Change: keys `skillEvalCases(id)`, `skillEvalDashboard(id)`; `useSkillEvalCases`, `useCreateSkillEvalCase`,
  `useSkillEvalDashboard` (polls while a run is running; on settle invalidates cases + overview),
  `useStartSkillEvalRun(skillId)` (scope `eval-run:skill:<id>`, invalidate on success and error);
  `useCreateEvalCaseFromFinding` takes the owner choice. `RunHistoryTable` gets `variant: "agent" | "skill"`; skill
  columns: date, skill version, host (name · v), model, dataset, recall, precision, citation, traces passed, trials,
  cost, status (S7/AC-15).
- AC: S7/AC-15, S7/AC-16
- Skills: frontend-architecture, react-best-practices, security, react-testing-library
- Depends on: G3
- Acceptance: agent variant output unchanged (existing test).
- Tests by: implementer — "S7/AC-15: skill variant columns", "S7/AC-16: dashboard polls while running"
- Verify: `./scripts/agent-check.sh client test related client/src/lib/hooks/evals.ts client/src/components/evals/RunHistoryTable/RunHistoryTable.tsx`

### T24 [client] Skills page Evals tab
- Files: `client/src/app/skills/_components/SkillsView/_components/SkillEvalsTab/{SkillEvalsTab.tsx,SkillEvalsTab.test.tsx,index.ts,styles.ts}` (new; `index.ts` = `export { SkillEvalsTab } from "./SkillEvalsTab";`), `SkillsView/constants.ts` (edit: `{ key: "evals", labelKey: "detail.tabs.evals", icon: "Target" }`), `SkillDetail/SkillDetail.tsx` (edit), `client/messages/en/skills.json`, `client/messages/en/eval.json` (edit)
- Change: host selector (native `<select>` with a visible label, options = `dashboard.hosts`, initial =
  `default_host_agent_id`, kept in local state; no persistence), trials 1–5 + "Run all evals" (disabled + polite
  "Running…" while a run runs), `MetricCards` (latest + deltas, "—" before first run), failed-run reason / 400 / 409
  text in `role="alert"`, counter "Eval cases <passed>/<total> passing", `CaseList` with `hostAgentId` = selected host
  (row Run / Edit / Delete), "New eval case" link to `/skills/<id>/cases/new`, empty state (S7/AC-2 text + CTA),
  history `RunHistoryTable variant="skill"` + `DatasetWarning` when versions differ (promote `DatasetWarning` to
  `components/evals/` if imported from `app/evals/[agentId]/_components/` — cross-route import is forbidden).
  Loading → `Skeleton`; error → `ErrorState` with Retry. No hosts in the workspace → Run disabled with the reason.
  Long names truncated with `title`.
- AC: S7/AC-1, S7/AC-2, S7/AC-4, S7/AC-7, S7/AC-10, S7/AC-11, S7/AC-14, S7/AC-15, S7/AC-16, S7/AC-17, S7/AC-19
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, react-testing-library; ux-states-a11y
- Depends on: T23
- Acceptance: `?tab=evals` opens it; keyboard-operable; icon buttons named.
- Tests by: implementer — SkillEvalsTab cases in 1a
- Verify: `./scripts/agent-check.sh client test related client/src/app/skills/_components/SkillsView/_components/SkillEvalsTab/SkillEvalsTab.tsx`

### T25 [client] New skill case page
- Files: `client/src/app/skills/[id]/cases/new/{page.tsx,styles.ts}` (new), `client/src/components/evals/CaseEditor/CaseEditor.tsx` (edit), `CaseEditor.test.tsx` (edit)
- Change: page renders `CaseEditor owner={{ kind: "skill", id }}`, back to `/skills/<id>?tab=evals`; `CaseEditor`
  picks `useCreateSkillEvalCase` vs `useCreateEvalCase` by owner kind; same 400 field errors and Run on save.
- AC: S7/AC-3
- Skills: frontend-architecture (→ `references/nextjs-architecture.md`), react-best-practices, next-best-practices, security, react-testing-library
- Depends on: T24
- Acceptance: one `h1`; breadcrumb back to the skill.
- Tests by: implementer — "S7/AC-3: skill owner posts to /skills/:id/eval-cases"
- Verify: `./scripts/agent-check.sh client test related client/src/components/evals/CaseEditor/CaseEditor.tsx`

### T26 [client] Owner choice in "Turn into eval case"
- Files: `client/src/components/findings/FindingCard/_components/TurnIntoEvalCase/TurnIntoEvalCase.tsx` (+ test), `client/messages/en/eval.json`
- Change: when `preview.owner_options.length > 1` show a labelled owner `<select>` (agent default, then skills);
  Save sends `{ owner_kind, owner_id }`; with one option no selector. Run case after save works for a skill case
  (server default host, TD8).
- AC: S7/AC-6
- Skills: frontend-architecture, react-best-practices, security, react-testing-library; ux-states-a11y
- Depends on: T23
- Acceptance: as 1a.
- Tests by: implementer — "S7/AC-6 …"
- Verify: `./scripts/agent-check.sh client test related client/src/components/findings/FindingCard/_components/TurnIntoEvalCase/TurnIntoEvalCase.tsx`

### T27 [client] Eval Dashboard Skills section
- Files: `client/src/app/evals/_components/EvalOverview/EvalOverview.tsx` (+ test, styles), `client/messages/en/eval.json`
- Change: section "Skills" (h2) listing `overview.skills`: name (link `/skills/<id>?tab=evals`), recall / precision /
  citation of `latest`, passed / total (`traces_passed/traces_total`), "—" before the first done run; empty → the
  section is hidden or shows a one-line empty text.
- AC: S7/AC-18
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, react-testing-library
- Depends on: T23
- Acceptance: agents section unchanged.
- Tests by: implementer — "S7/AC-18 …"
- Verify: `./scripts/agent-check.sh client test related client/src/app/evals/_components/EvalOverview/EvalOverview.tsx`

**G4 checkpoint:** `./scripts/agent-check.sh client` · `./scripts/agent-check.sh shared`.

## 6. Order & dependencies
T1 → T2 → T3 → T4 → T5 → T6 → T7 ‖ checkpoint G1 →
T8 → T9 → T10 → (T11, T12, T13) ‖ checkpoint G2 →
T14 → (T15, T17) → T16 → T18 → T19 → T20; T15 → T21; (T20, T21) → T22 ‖ checkpoint G3 →
T23 → T24 → T25; T23 → (T26, T27) ‖ checkpoint G4.

## 7. Test plan
- Tests per AC: section 1a (written by the implementer from the spec before the code of its task; names start with
  `S6/AC-n` / `S7/AC-n`).
- `verify:l06` (S6/AC-40/41 rules: model-free, no key): add `test/evals-case-check.test.ts` (G1) and
  `test/evals-skill.test.ts` (G3) to the script; new domain cases go into the already-listed `evals-domain.test.ts`;
  `shared-copy.test.ts` covers both contract changes; `evals.it.test.ts` (Docker-optional skip) covers both migrations
  and the new routes. No test calls a model (only `MockLLMProvider`); no test needs a model name.
- Final checks per package: `./scripts/agent-check.sh server`, `./scripts/agent-check.sh client`,
  `./scripts/agent-check.sh shared`; `cd server && pnpm verify:l06`.
- Integration: only `server/test/evals.it.test.ts` (the repository and schema change) — `./scripts/agent-check.sh server test evals.it.test.ts`.
- e2e: none.

## 8. Risks, assumptions, open questions
- Contract change of `EvalCaseLastResult.run_id` (required → nullable) and new required fields touch every client
  fixture and the agent Evals tab; T1 fixes them in the same task to keep typecheck green.
- `scoreTrial([case], [perCase])` returns `cases[0]` with `pass`, `found`, `violated`, `grounded` (verified
  `server/src/modules/evals/domain/scoring.ts:34-45,75`) — `checkOutcome` reuses it; no second copy of the overlap rule.
- `reviewSkills` relies on `reviews.run_id` being set for reviews produced by runs (`server/src/db/schema/reviews.ts:20`
  is nullable): a review without a run → only the agent option (S7/AC-6 condition not met) — matches the spec edge.
- S7/AC-19 "ticked and enabled" interpreted as the effective set (TD9) — confirm.
- Skill runs of a deleted skill stay in `eval_runs` with `skill_id` NULL and are unreachable (TD10) — acceptable per
  the spec edge "runs go with it" only if the user agrees they need not be physically deleted.
- Host agent project docs: the context builder resolves project context for the HOST agent + this skill
  (`context-builder.ts:103-109`) — consistent with S7/AC-8 "context rules of SPEC-06 AC-14".
- LLM model: no model is chosen anywhere in this plan (checks and skill runs use the agent's / host's configured
  model). Where a model must be named (manual demo runs), use Haiku 5.5 (`claude-haiku-5-5` / `anthropic/claude-haiku-5.5`).
- Large client diff (promotion `git mv` in T8): reviewers may treat moved lines as new (`client/INSIGHTS.md:38`).
- Open questions for the user: none — TD1–TD12 confirmed as recommended (2026-12-15).
- Recommendations not yet accepted: see TD7 alternative (merging create/edit Case Editor) — not planned.

## 9. Notes for architecture & security reviewers
- New inputs: `POST /eval-cases/:id/check` (`host_agent_id`), `POST /skills/:id/eval-runs` (`trials`, `host_agent_id`),
  `POST /findings/:id/eval-case` (`owner_kind`, `owner_id`), `POST /skills/:id/eval-cases` (pasted diff, ≤ 500 000
  chars). Every id must be resolved inside the workspace (agent, skill, case) — check workspace scoping in
  `skills.repo.ts` / `checks.repo.ts`.
- Owner choice: `owner_id` for a skill must be one of the review's `run_skills` — no arbitrary skill id.
- LLM prompt inputs: case diffs (untrusted, through the existing pipeline delimiters), skill body (not wrapped, by
  design — `server/INSIGHTS.md:32`; a globally disabled skill now reaches an eval prompt, S7/AC-20).
- Stored / shown failure text: only fixed sentences (`runFailureReason`, `MSG_*`) for checks and skill runs.
- Layers: the evals repository reads `skills`, `agent_skills`, `run_skills` (infra reading shared schema, like it reads
  `findings`); the skills repository deletes `eval_cases` / `eval_datasets` rows (TD10) — the only cross-module write.
- Client: shared eval UI moves to `components/evals/`; no `app/` → `app/` imports; new page `/skills/[id]/cases/new`.
- Background work: checks are fire-and-forget with `.catch` + boot orphan sweep; deadline 30 min.

## Implementation log
<!-- filled by implementer -->
