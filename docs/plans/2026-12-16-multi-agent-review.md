# Development Plan: Multi-Agent Review

- Status: DONE        <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 1
- Date: 2026-12-16
- Modules: server | client
- Spec: `specs/2026-12-16-multi-agent-review.md` (SPEC-08, Status approved, rev 3)
- Execution mode: multi-agent   <!-- fixed by the user before planning: /run-plan, ≤5 implementers (target 3) -->

## L07 rules for this plan (read first)
- **No new tests in this plan (L07 exception, user decision).** The implementer writes NO test files and
  NO new test cases. The "Tests by" line of every task says `none (L07)`. Green gates are typecheck,
  lint, arch:check and the EXISTING tests: `./scripts/agent-check.sh server full`,
  `./scripts/agent-check.sh client full`, `./scripts/agent-check.sh shared`. Existing tests may be
  *adjusted* only where this plan says so (moved file paths, hook mocks of a changed page, deleted
  component) — never weakened to pass.
- **plan-verifier:** an AC whose verification method is `test` and has no test is reported as
  **"test deferred (L07)"**, not as a failure. `demonstration` ACs are checked by the manual run of
  3 agents on the demo PR (section 7).
- **Review chain inside /run-plan:** implementers → `architecture-reviewer` → fix loop (≤ 2 iterations,
  ≤ 2 fix subagents) → `plan-verifier` last. No `/code-review` inside run-plan. The user runs
  `/pr-self-review` before the PR.
- **Simplicity:** no new abstractions; anything not required by an AC is out (see section 2).
- **Worktree:** `../devdigest-review`, branch `feat/multi-agent-review`, API 3001 / web 3000, DB
  `devdigest_review` in the shared Postgres. Never `docker compose down -v`. Never touch `ci/`,
  `agent-runner/` (AC-30). Feature B (Export to CI, SPEC-09) works in another worktree.
- **Models:** agents keep their configured models (deepseek-v4-flash via OpenRouter). The feature adds
  0 LLM calls. Subagents use Haiku 5.5 where a model choice is needed.

## 0. Execution mode
- Chosen (user): **multi-agent**, 3 implementer groups with disjoint file ownership.
- Multi-agent grouping:
  - **G1 = T1–T6 [server + shared contracts]** — AC-1–12, 29, 32, 33 (server part), 14 (server part).
  - **G2 = T7–T10 [client: data layer, shared components, PR page]** — AC-13, 14, 15, 16, 19 (picker), 20, 24.
    Starts once **T1** is done (needs the synced contracts); runs in parallel with T2–T6.
  - **G3 = T11–T14 [client: Multi-Agent Review route + nav]** — AC-17, 18, 19 (page), 21–23, 25–28, 33, 34.
    Starts after **G2** (uses G2's hooks, `AgentChecklist`, `RunTraceDrawer` and the `multiAgent.json` file).
  - then `architecture-reviewer` → fix loop (≤ 2 × ≤ 2 subagents) → `plan-verifier`.
- Single-agent pass (not chosen): T1 → … → T14 in one run; cheaper in hand-offs, but one very large context
  (≈ 35 files across 2 packages).
- Why multi-agent fits: two packages, a contract + DB change, ~35 files; G1 and G2 are independent after T1,
  so wall-clock ≈ G1 ‖ G2 + G3; each implementer loads only its package's skills.

## 1. Goal & done criteria
Run a chosen set of agents (≥ 1) on one PR as one multi-run, all in parallel with failures isolated; show a
time / cost estimate before the run; show a results view (Columns with live statuses, Tabs + detail with the
existing finding actions), deterministic finding groups with per-agent attribution and a "Where agents
disagree" block; add a "Multi-Agent Review" nav page. Done = every AC in 1a is met (implementation +
verification method; `test` ACs: test deferred in L07) and the manual 3-agent run on the demo PR passes.

## 1a. Traceability (AC → task → test → commit)
| AC-ID | Tasks | Verification in L07 (test deferred unless stated) | Commit |
|---|---|---|---|
| AC-1 | T1, T2, T4, T5 | test deferred (L07); demo: POST with 3 ids → `multi_run_id` + 3 runs | |
| AC-2 | T4 | test deferred (L07); demo: `curl` with `[]`, duplicate, unknown id → 400 `invalid_run_request` | |
| AC-3 | T1, T4, T5 | test deferred (L07); existing `server/test/reviews.it.test.ts` (`{agentId}`, `{all:true}` cases) stays green | |
| AC-4 | T4 | test deferred (L07); demo: 3 columns show Running at the same time | |
| AC-5 | T4 | test deferred (L07); demo: one agent with a broken model → Failed, others Done | |
| AC-6 | T1, T2, T3, T4, T5 | test deferred (L07) | |
| AC-7 | T3 | test deferred (L07) | |
| AC-8 | T2, T4, T5 | test deferred (L07) | |
| AC-9 | T2, T4, T5 | test deferred (L07) | |
| AC-10 | T1, T3 | test deferred (L07) | |
| AC-11 | T1, T3 | test deferred (L07) | |
| AC-12 | T3 | test deferred (L07) | |
| AC-13 | T9, T10 | demonstration | |
| AC-14 | T1, T6, T9 | test deferred (L07); demo on picker + Configure run | |
| AC-15 | T7, T9, T10, T11 | demonstration | |
| AC-16 | T9 | demonstration | |
| AC-17 | T11 | demonstration (layout fixed in the screenshot round, D4) | |
| AC-18 | T11 | demonstration | |
| AC-19 | T9, T11 | demonstration | |
| AC-20 | T7, T10 | demonstration | |
| AC-21 | T13 | demonstration | |
| AC-22 | T7, T13 | demonstration | |
| AC-23 | T13 | demonstration | |
| AC-24 | T8, T12 | demonstration | |
| AC-25 | T13 | demonstration | |
| AC-26 | T14 | demonstration | |
| AC-27 | T12 | demonstration | |
| AC-28 | T12 | demonstration | |
| AC-29 | T1, T2 | inspection (contract docs + `agent_id`/`run_id` on every finding of the multi-run API; `GET /pulls/:id/reviews` already carries both, `server/src/vendor/shared/contracts/review-api.ts:26-27`) | |
| AC-30 | — (constraint on all tasks) | inspection: `git diff --name-only main... -- ci/ agent-runner/` is empty | |
| AC-31 | — (post-merge check) | demonstration after B is merged on top (main session, not this run) | |
| AC-32 | T3 | test deferred (L07) | |
| AC-33 | T2, T4, T13 | demonstration (delete an agent after a run → its column keeps the name) | |
| AC-34 | T12, T13, T14 | demonstration | |

Edge cases (spec "Edge cases") → coverage: duplicate id → T4 (AC-2); disabled agent id accepted → T4
(validation against `agents.list`, not `listEnabled`); diff load fails → existing `failAll`
(`server/src/modules/reviews/run-executor.ts:87-117`), shown by T13; agent with no findings → T3 (all takes
`did_not_flag`) + T13 ("0 findings"); deleted agent → T2/T4/T13 (AC-33); API restart → existing boot reaper
(`server/src/modules/reviews/repository/run.repo.ts:105-112`), shown as Failed by T13; two tabs → server state
only (T7 polling); repeated click → T9 (button disabled while pending); line-less finding → T3 (AC-32);
long titles / paths → T12–T14 (AC-34); unknown cost → T3 (sum of known, `null` when none) + T13 (`—`).

## 2. Scope
- In scope: `agentIds[]` on `POST /pulls/:id/review`; `agent_runs.multi_run_id` + `agent_runs.agent_name`
  (one migration); concurrent executor; multi-run read routes with computed groups / takes / totals;
  `avg_duration_ms` on the agent card stats; PR-page "Pick agents to run" picker + "Open multi-agent review"
  link; `/multi-agent-review` (latest → results, else Configure run) and `/multi-agent-review/[runId]`
  (Columns / Tabs, disagreements, trace drawer); nav item; RunTraceDrawer promoted to `src/components/`.
- Out of scope (dropped as not required by an AC): stored parent status; a list of multi-runs; cancel-all;
  per-agent colour / icon; a note under "did not flag"; persisting the Columns / Tabs choice; a transaction
  around multi-run creation (same non-transactional pattern as today's `runReview`, see section 8); new
  tests (L07); Esc / focus-return change in the `@devdigest/ui` `Drawer` kit (done locally in
  RunTraceDrawer, see Recommendations); server README API-map update (doc-writer after the run);
  mcp-server changes (old `{agentId}` body keeps working, AC-3).

## 3. Context read
| Source | Key constraint / fact |
|---|---|
| `specs/2026-12-16-multi-agent-review.md` | 34 ACs (AC-1…AC-34), D1–D11; L07 note: no tests, `test` ACs deferred |
| `specs/2026-12-16-multi-agent-review.research.md` | reference branch used union-find on file+lines only; our spec adds title similarity; insights list |
| `~/.claude/plans/cryptic-plotting-quiche-…md` | L07 decisions: ≤5 implementers, no tests, architecture-reviewer → fix loop → plan-verifier |
| `CLAUDE.md` | shared contracts copied (server canonical → `check-shared.sh --fix`); mcp-server standalone; API 127.0.0.1 only |
| `client/CLAUDE.md` | `src/vendor/ui` internals: "extend, don't fork", do not touch without discussion → Drawer kit untouched |
| `server/INSIGHTS.md:19` | completion is learned from run status (`agent_runs`), not from the trace → the multi-run read uses `agent_runs.status` |
| `server/INSIGHTS.md:27-28` | `cost_usd` NULL = unknown, never coalesced to 0 → AC-7 total |
| `server/INSIGHTS.md:29` | route → `compose.ts` → service → repository; arch baseline `[]` — fix, don't baseline |
| `server/INSIGHTS.md:66` | `pnpm db:generate` can hang without TTY on rename prompts; only additive columns here, check SQL afterwards |
| `server/INSIGHTS.md:72` | terminal status written AFTER `saveRunTrace` — keep the order in the concurrent executor |
| `server/INSIGHTS.md:60` | rate-limit not registered under `NODE_ENV=test` (no impact; route keeps 10/min) |
| `client/INSIGHTS.md:18` | query keys only in `lib/hooks/keys.ts`; pages never call `useQueryClient` |
| `client/INSIGHTS.md:19` | UI imports `ApiError` from `@/lib/api-error`, never `@/lib/api` |
| `client/INSIGHTS.md:20,23` | a component used by two routes moves to `src/components/` (arch:check forbids cross-route `_components`); FindingCard is shared |
| `client/INSIGHTS.md:25` | reuse `useInvalidateOnRunsSettled`, no per-tab refetches (PR page unchanged) |
| `client/INSIGHTS.md:35` | ESLint bans `../../../` imports (tests exempt, `client/eslint.config.mjs:27-43`) and `export *` |
| `client/INSIGHTS.md:54` | new message keys need a full page reload while `next dev` runs |
| `client/INSIGHTS.md:57` | `vi.mock` matches the exact specifier → mock `@/lib/hooks/multi-agent` in the PR page test |
| `client/INSIGHTS.md:61` | per-row announcements: `aria-live="polite"` spans, not many `role="status"` |
| `server/src/modules/reviews/routes.ts:30-50` | POST handler: `resolveTargets` → `runReview`; rate limit 10/min; body `OptionalRunRequest` |
| `server/src/modules/reviews/service.ts:59-70,116-151` | `resolveTargets` (agentId 404 / all), `runReview` creates runs then fire-and-forget executor |
| `server/src/modules/reviews/run-executor.ts:124-151` | sequential `for … await` loop with per-agent try/catch → make concurrent |
| `server/src/modules/reviews/run-executor.ts:314-329` | trace saved before `completeAgentRun('done')`; findings inserted before both (`:226-238`) |
| `server/src/modules/reviews/repository/run.repo.ts:39-69,117-140` | runs join `agents.name` (lost on delete); `createAgentRun` values |
| `server/src/modules/reviews/repository.ts:25-200` | facade class over `repository/*.repo.ts` — new repo file is composed the same way |
| `server/src/modules/reviews/helpers.ts:41-62` | `findingRowToDto` — reuse for multi-run findings |
| `server/src/db/schema/runs.ts:19-44,77-86` | `agent_runs` (agent_id ON DELETE SET NULL, no name, no link); `multi_agent_runs(id, workspace_id, pr_id, ran_at)` unused |
| `server/src/db/schema/reviews.ts:18-20,37-38` | `reviews.agent_id/run_id` (no FK); `findings.start_line/end_line` NOT NULL → AC-32 definition |
| `server/src/db/migrations/meta/_journal.json` | last migration `0026_certain_skin` → next is 0027 |
| `server/src/vendor/shared/contracts/platform.ts:352-356` | `RunRequest {agentId?, all?}` |
| `server/src/vendor/shared/contracts/review-api.ts:15-59` | `FindingRecord`, `ReviewRecord` (agent_id, run_id), `ReviewRunResponse` |
| `server/src/vendor/shared/contracts/observability.ts:18-86` | unused `AgentColumn` (no `cancelled`), `Conflict`, `MultiAgentRun` — no importer in server/client/mcp-server (grep) |
| `server/src/vendor/shared/contracts/knowledge.ts:150,362-387` | `STATS_WINDOW_DAYS = 30`; `Agent.stats {runs, accept_rate, avg_cost_usd}` |
| `server/src/modules/agents/repository.ts:383-413` | `runAggregates` already computes `avgDurationMs` over done runs in the window |
| `server/src/modules/agents/helpers.ts:137-151`, `service.ts:71-85` | `agentCardStats` drops `avgDurationMs`; `empty` stats object |
| `server/src/app.ts:139-180` | zod body failure → 422 `validation_error`; `AppError` → its own code/status → AC-2 checks must be in the service |
| `server/src/modules/_shared/schemas.ts:11` | `IdParams` = uuid → malformed id is 422 (not 404) |
| `server/src/modules/brief/routes.ts:19`, `intent/routes.ts:23` | precedent for `200: X.nullable()` responses (AC-8) |
| `mcp-server/src/contracts/api.ts:104-109` | mcp reads `ReviewRunResponse` with a non-strict object → an extra optional `multi_run_id` is safe |
| `client/src/app/repos/[repoId]/pulls/[number]/page.tsx:17,147-158,218-226` | RunTraceDrawer via `?trace`; header props `onRunStart/onRunsStarted` |
| `client/src/app/repos/[repoId]/pulls/[number]/_components/PrDetailHeader/PrDetailHeader.tsx:92-99` | header mounts `RunReviewDropdown` |
| `client/src/app/repos/[repoId]/pulls/[number]/_components/RunReviewDropdown/RunReviewDropdown.tsx` | the one-or-all dropdown replaced by AC-13; only consumer of `useRunReview` |
| `client/src/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer/RunTraceDrawer.tsx:36-107` | self-contained (imports only `@/lib`, `@/components`, `@devdigest/ui`, own children) → movable |
| `client/src/app/repos/[repoId]/pulls/[number]/pr-brief-navigation.test.tsx:56-73` | renders the real PR page with hook mocks; must also mock `@/lib/hooks/multi-agent` |
| `client/src/vendor/ui/kit/Drawer.tsx:4-66` | no Esc handling, no focus return |
| `client/src/vendor/ui/kit/Checkbox.tsx:5-47`, `kit/Dropdown.tsx:62-90`, `kit/types.ts:5-16` | Checkbox has no `disabled`; Dropdown items close on click (no checkboxes) |
| `client/src/vendor/ui/nav.ts:21-38` | NAV groups; labels are literals in this file (existing convention) |
| `client/src/components/app-shell/helpers.ts:28` | pathname containing `/multi-agent` → active key `multi-agent` |
| `client/src/lib/hooks/reviews.ts:122-182,188-235` | `useRunReview`, `useFindingAction` invalidations, `useRunEvents` SSE |
| `client/src/lib/hooks/keys.ts:8-72` | key factory |
| `client/src/components/findings/FindingCard/FindingCard.tsx:28-135` | actions Accept / Dismiss / TurnIntoEvalCase; takes `FindingRecord` |
| `client/src/components/run-cost/helpers.ts:6-15` | `formatCost` (`—` for null) |
| `client/src/i18n/request.ts:16-25` | every `messages/en/*.json` file auto-loads as a namespace |
| `client/messages/en/prReview.json:2-13` | `finding.learn` key exists unused |
| `.claude/skills/onion-architecture/SKILL.md` + `references/drizzle.md` §4 | rings; routes → service only; pure rules in a named pure file; tx pattern (not used, see §8) |
| `.claude/skills/frontend-architecture/SKILL.md` | colocate then promote; one-line `index.ts`; strings in messages; API shapes from `@devdigest/shared` |
| `.claude/skills/fastify-best-practices/SKILL.md` | zod schemas on route params / query / response |
| `.claude/skills/drizzle-orm-patterns/SKILL.md` | query builder, `inArray`, left joins |
| `.claude/skills/postgresql-table-design/SKILL.md` | FK columns need a manual index; TEXT for strings |
| `.claude/skills/zod/SKILL.md` | enums for fixed sets; avoid optional abuse; `z.infer` types |
| `.claude/skills/security/SKILL.md` | validate ids at the edge, workspace scoping (A01), no HTML from model text |
| `.claude/skills/typescript-expert/SKILL.md` | strict typing, no `any` |
| `.claude/skills/react-best-practices/SKILL.md` | derive, don't store; ≤ 200 lines per component; state colocated |
| `.claude/skills/next-best-practices/SKILL.md` + `suspense-boundaries.md` | `useSearchParams` in a static route needs a `<Suspense>` boundary |
| `.claude/skills/ux-states-a11y/SKILL.md` | loading / empty / error / not-found states, Esc + focus return, polite live regions, status text not colour-only |
| `.claude/skills/pr-self-review/routing.json` | file globs → skills used in every task's Skills line |

## 4. Affected modules & contracts
- **Shared schemas** (`server/src/vendor/shared/contracts/`, then `./scripts/check-shared.sh --fix`):
  - `platform.ts` `RunRequest`: add `agentIds: z.array(z.string()).optional()` (no `.min(1)`: emptiness and
    duplicates are checked in the service so the API answers 400 `invalid_run_request`, not the 422 the zod
    edge produces). Doc: when `agentIds` is present it wins over `agentId` / `all`.
  - `review-api.ts` `ReviewRunResponse`: add `multi_run_id: z.string().optional()` (absent for the legacy
    bodies → AC-3 shape unchanged). JSDoc on `ReviewRecord.agent_id` / `run_id`: "finding attribution — every
    finding of this review belongs to this agent run; shared contract read by feature B" (AC-29).
  - `observability.ts` Multi-Agent section rewritten (old unused `AgentColumnFinding`, `ConflictTake`,
    `Conflict` removed; header comment updated):
    ```ts
    export const MultiRunFinding = FindingRecord.extend({
      run_id: z.string(), agent_id: z.string().nullable(), agent_name: z.string(),
    });
    export const AgentColumn = z.object({
      run_id: z.string(), agent_id: z.string().nullable(), agent_name: z.string(),
      provider: z.string().nullable(), model: z.string().nullable(),
      status: z.enum(['running', 'done', 'failed', 'cancelled']), error: z.string().nullable(),
      verdict: z.string().nullable(), score: z.number().int().nullable(), summary: z.string().nullable(),
      duration_ms: z.number().int().nullable(), cost_usd: z.number().nullable(),
      tokens_in: z.number().int().nullable(), tokens_out: z.number().int().nullable(),
      findings: z.array(MultiRunFinding),
    });
    export const GroupTake = z.object({
      run_id: z.string(), agent_id: z.string().nullable(), agent_name: z.string(),
      take: z.union([Severity, z.literal('did_not_flag'), z.literal('run_failed')]),
    });
    export const FindingGroup = z.object({
      file: z.string(), start_line: z.number().int(), end_line: z.number().int(), title: z.string(),
      members: z.array(MultiRunFinding), takes: z.array(GroupTake),
    });
    export const MultiAgentRun = z.object({
      id: z.string(), pr_id: z.string(), pr_number: z.number().int(), pr_title: z.string(),
      ran_at: z.string(), agent_count: z.number().int(),
      total_duration_ms: z.number().int().nullable(), total_cost_usd: z.number().nullable(),
      columns: z.array(AgentColumn), groups: z.array(FindingGroup),
    });
    ```
  - `knowledge.ts` `Agent.stats`: add `avg_duration_ms: z.number().nullable()` (AC-14).
- **API routes** (reviews module):
  - `POST /pulls/:id/review` body `{ agentIds: string[] }` → `200 { pr_id, runs[], reviews: [], multi_run_id }`;
    400 `invalid_run_request` (AC-2); 404 unknown PR; legacy bodies unchanged (AC-3).
  - `GET /multi-agent-runs/latest?pr_id=<uuid?>` → `200 MultiAgentRun | null` (workspace, or one PR; AC-8).
  - `GET /multi-agent-runs/:id` → `200 MultiAgentRun`; 404 unknown / other workspace (AC-6, AC-9).
  - `GET /agents` → `stats.avg_duration_ms` added (AC-14).
- **DB** (migration 0027, generated): `agent_runs.multi_run_id uuid NULL REFERENCES multi_agent_runs(id) ON
  DELETE SET NULL` + index `agent_runs_multi_run_idx`; `agent_runs.agent_name text NULL` (name at run time,
  AC-33). `multi_agent_runs` table reused as is. No new tables.
- **Client**: hooks `lib/hooks/multi-agent.ts`; keys; `components/run-trace/RunTraceDrawer` (moved);
  `components/multi-agent/AgentChecklist`; PR route `_components/AgentPicker` (replaces `RunReviewDropdown`);
  route `app/multi-agent-review/` (+ `[runId]`); nav item; messages `messages/en/multiAgent.json` (+ one key in
  `prReview.json`).

## 5. Tasks

### T1 [server/shared] Contracts for agentIds, multi-run view, estimate
- Files: `server/src/vendor/shared/contracts/platform.ts` (edit), `server/src/vendor/shared/contracts/review-api.ts` (edit),
  `server/src/vendor/shared/contracts/observability.ts` (edit), `server/src/vendor/shared/contracts/knowledge.ts` (edit);
  `client/src/vendor/shared/**` (synced by `./scripts/check-shared.sh --fix`, never hand-edited)
- Change: exactly the shapes in section 4. `observability.ts` imports `FindingRecord` from `./review-api.js`
  (no cycle: review-api does not import observability). Keep the `AgentStats` / `CuratorResult` parts untouched.
- AC: AC-1, AC-3, AC-6, AC-7, AC-10, AC-11, AC-14, AC-29
- Skills: zod, typescript-expert
- Depends on: —
- Acceptance: contracts compile in both packages; `./scripts/agent-check.sh shared` green; `ReviewRunResponse`
  without `multi_run_id` still parses the legacy response; JSDoc attribution note present (AC-29).
- Tests by: none (L07)
- Verify: `./scripts/check-shared.sh --fix && ./scripts/agent-check.sh shared && ./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh client typecheck`

### T2 [server] DB link + stored agent name + multi-run repository
- Files: `server/src/db/schema/runs.ts` (edit), `server/src/db/migrations/0027_*.sql` + `meta/*` (new, via
  `pnpm db:generate` in `server/`), `server/src/modules/reviews/repository/run.repo.ts` (edit),
  `server/src/modules/reviews/repository/multi-run.repo.ts` (new), `server/src/modules/reviews/repository.ts` (edit)
- Change:
  - `agentRuns`: `multiRunId: uuid('multi_run_id').references(() => multiAgentRuns.id, { onDelete: 'set null' })`,
    `agentName: text('agent_name')`, index `agent_runs_multi_run_idx` on `multi_run_id`. Generate the
    migration (INSIGHTS:66 — if it prompts, use the documented non-interactive workaround; check the SQL is
    two `ADD COLUMN` + one FK + one `CREATE INDEX`, nothing dropped). Apply it to the worktree DB only:
    `pnpm db:migrate` with the worktree `.env` (`devdigest_review`).
  - `createAgentRun` values gain `agentName: string` and `multiRunId?: string | null` (written as given).
  - `multi-run.repo.ts` (all workspace-scoped):
    `createMultiRun(db, {workspaceId, prId}) → id`;
    `getMultiRun(db, workspaceId, id) → { id, prId, ranAt, prNumber, prTitle } | undefined` (join `pull_requests`);
    `latestMultiRunId(db, workspaceId, prId?) → string | null` (order `ran_at desc`, limit 1);
    `runsOfMultiRun(db, multiRunId) → rows` (`agent_runs` left join `agents` for the fallback name; ordered
    `ran_at`, then `id`) mapped to a plain repo type with `agentName = run.agentName ?? agents.name ?? '—'`;
    `reviewsOfRuns(db, runIds) → { review: ReviewRow; findings: FindingRow[] }[]` (`kind = 'review'`,
    `inArray(reviews.runId, runIds)`; empty list → `[]` without a query).
  - `ReviewRepository` gets one-line facade methods for each.
- AC: AC-1, AC-6, AC-8, AC-9, AC-29, AC-33
- Skills: onion-architecture (→ `references/drizzle.md`), drizzle-orm-patterns, postgresql-table-design, typescript-expert, security
- Depends on: T1
- Acceptance: migration applies on `devdigest_review`; no query without a workspace filter on the multi-run
  row; repository returns mapped types, not raw `$inferSelect` across the service boundary (findings are mapped
  in T3/T4 with `findingRowToDto`).
- Tests by: none (L07)
- Verify: `./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh server arch`

### T3 [server] Pure grouping, takes and totals
- Files: `server/src/modules/reviews/multi-run.ts` (new, pure: no I/O, no drizzle, no Fastify)
- Change: functions over already-mapped data:
  - `multiRunTotals(columns)` → `total_duration_ms` = max of known `duration_ms` (null when none);
    `total_cost_usd` = sum of non-null `cost_usd`, `null` when none known (never counts null as 0; AC-7).
  - `groupFindings(columns)` (AC-10, 11, 12, 32):
    1. Flatten all `MultiRunFinding`s; sort by `file`, `start_line`, column order, `id` (deterministic input).
    2. **Has a line range** = `start_line >= 1 && end_line >= start_line` (DB columns are NOT NULL,
       `server/src/db/schema/reviews.ts:37-38`, so "no range" is a non-positive / inverted range). A finding
       without a range always becomes its own group (AC-32).
    3. Greedy, single pass: a finding joins the FIRST existing group (creation order) that contains a member of
       a **different run** in the same file whose inclusive range overlaps
       (`a.start <= b.end && b.start <= a.end`) and whose title is similar; else it opens a new group.
    4. **Title similarity (D1, threshold fixed here):** tokenise lower-cased titles on non-alphanumerics,
       keep tokens of length ≥ 3 not in a fixed stopword list (`the, and, for, with, from, this, that, not,
       are, was, has, may, can, into, when, use, used, missing`); similarity = |A ∩ B| / min(|A|, |B|) (overlap
       coefficient); **similar ⇔ |A ∩ B| ≥ 2, OR (|A ∩ B| ≥ 1 and similarity ≥ 0.5)** (changed in fix round 2 by user decision after the demo); an empty token set is never similar.
       Why: model titles are short (≈ 4–10 words) and two agents phrase one issue differently ("SQL injection in
       user lookup" vs "Unsanitized id enables SQL injection"); Jaccard penalises the longer title, so it misses
       such pairs; the overlap coefficient at 0.5 means half of the shorter title's content words reappear,
       which together with the mandatory same-file + overlapping-lines gate keeps false merges rare. Pure,
       deterministic, no LLM.
    5. Group fields: `file`; `start_line` = min, `end_line` = max of members; `title` = first member's title;
       `members` unchanged (AC-10, AC-12: nothing persisted is touched).
    6. `takes`: one per column in column order — the most severe member severity of that run
       (CRITICAL > WARNING > SUGGESTION); `'did_not_flag'` if the run is `done` with no member here;
       `'run_failed'` if the run is `failed` / `cancelled` (AC-11 rev 3).
    7. Order groups by `file`, then `start_line`, then creation order (AC-12).
  - `buildMultiRun(header, columns)` → `MultiAgentRun` (agent_count = columns.length, totals, groups).
- AC: AC-7, AC-10, AC-11, AC-12, AC-32
- Skills: onion-architecture, typescript-expert, security
- Depends on: T1
- Acceptance: no imports except `@devdigest/shared` types; matches the 7 rules above literally.
- Tests by: none (L07) — follow-up: unit tests per AC-7/10/11/12/32 in `server/test/multi-run-domain.test.ts`
- Verify: `./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh server arch`

### T4 [server] Service: agent set validation, multi-run start, concurrent executor, reads
- Files: `server/src/modules/reviews/service.ts` (edit), `server/src/modules/reviews/run-executor.ts` (edit)
- Change:
  - `resolveAgentSet(workspaceId, agentIds)` (AC-2): empty → `AppError('invalid_run_request', 'Select at least one agent', 400)`;
    duplicate → same code ("Duplicate agent id"); any id not in `agentsRepo.list(workspaceId)` (in-memory
    compare, so a malformed id never reaches a uuid cast) → same code ("Unknown agent"). Disabled agents are
    accepted (edge case). All checks run before any insert → no multi-run / agent run on 400.
  - `runReview(workspaceId, prId, targets, logger, opts?: { multi?: boolean })`: after the PR / repo lookups (404
    first), when `opts.multi` create the `multi_agent_runs` row and pass `multiRunId` to every `createAgentRun`;
    return `multi_run_id` only in that case. Every `createAgentRun` (legacy too) now stores `agentName: agent.name`.
  - Executor (AC-4, AC-5): replace the `for … await` loop (`run-executor.ts:124-151`) with
    `await Promise.all(jobs.map(async ({agent, runId}) => { …same body, same try/catch… }))`; each job keeps its
    own try/catch so the promise never rejects and one failure / cancel never stops a sibling. Keep the trace
    → `completeAgentRun` order (INSIGHTS:72). This also makes `{all:true}` parallel (same code path; response
    shape unchanged).
  - `getMultiRun(workspaceId, id)` → 404 `NotFoundError` when the row is missing or in another workspace (AC-9);
    loads runs + reviews, maps findings with `findingRowToDto` + `run_id/agent_id/agent_name` (agent_id from the
    run row), status text outside the enum → `'failed'`, verdict/summary from the run's review; calls
    `buildMultiRun` (T3).
  - `latestMultiRun(workspaceId, prId?)` → `latestMultiRunId` → `getMultiRun` or `null` (AC-8).
- AC: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-8, AC-9, AC-33
- Skills: onion-architecture, typescript-expert, security
- Depends on: T2, T3
- Acceptance: no new LLM call; no `drizzle-orm` import in service/executor; external I/O unchanged — per-call
  LLM timeouts / errors are the existing reviewer-core + adapter behaviour; the feature adds no new external call,
  pagination or deadline (fan-out = number of selected agents, bounded by the workspace's agents since
  duplicates are rejected).
- Tests by: none (L07) — follow-up: `server/test/multi-run.it.test.ts` (AC-1–9 via inject)
- Verify: `./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh server test related src/modules/reviews/service.ts src/modules/reviews/run-executor.ts`

### T5 [server] Routes
- Files: `server/src/modules/reviews/routes.ts` (edit)
- Change: POST handler — `if (body.agentIds !== undefined)` → `resolveAgentSet` → `runReview(…, { multi: true })`
  → `{ pr_id, runs, reviews, multi_run_id }`; else today's path untouched (AC-3). Add
  `GET /multi-agent-runs/latest` (querystring `z.object({ pr_id: z.string().uuid().optional() })`, response
  `{ 200: MultiAgentRun.nullable() }`) and `GET /multi-agent-runs/:id` (`IdParams`, response `{ 200: MultiAgentRun }`).
  Both call one service method after `getContext`. Update the module header comment with the new routes.
- AC: AC-1, AC-3, AC-6, AC-8, AC-9
- Skills: fastify-best-practices (→ `rules/schemas.md`), onion-architecture, zod, typescript-expert, security
- Depends on: T4
- Acceptance: routes call only the service; static `/latest` is matched before `/:id`; no rate-limit change
  on POST; reads use the default limits.
- Tests by: none (L07)
- Verify: `./scripts/agent-check.sh server check`

### T6 [server] Average duration on the agent card stats
- Files: `server/src/modules/agents/helpers.ts` (edit), `server/src/modules/agents/service.ts` (edit)
- Change: `agentCardStats` sets `avg_duration_ms: r.avgDurationMs` (already computed by `runAggregates` over
  `done` runs of the last `STATS_WINDOW_DAYS = 30`); `empty` stats gets `avg_duration_ms: null`.
- AC: AC-14
- Skills: onion-architecture, typescript-expert, security
- Depends on: T1
- Acceptance: `GET /agents` items carry `stats.avg_duration_ms` (number or null); no new query.
- Tests by: none (L07)
- Verify: `./scripts/agent-check.sh server full` (G1 final gate: typecheck · lint · unit + integration tests · arch)

### T7 [client] Data layer: keys, multi-run hooks, invalidation, legacy hook removal
- Files: `client/src/lib/hooks/keys.ts` (edit), `client/src/lib/hooks/multi-agent.ts` (new),
  `client/src/lib/hooks/reviews.ts` (edit), `client/src/lib/hooks/index.ts` (edit),
  `client/src/app/repos/[repoId]/pulls/[number]/pr-brief-navigation.test.tsx` (edit: mocks only)
- Change:
  - keys: `multiRunAll: () => ["multi-run"]`, `multiRun: (id) => ["multi-run", id]`,
    `multiRunLatest: (prId) => ["multi-run", "latest", prId ?? null]`.
  - `multi-agent.ts`: `useStartMultiRun()` (POST `/pulls/:prId/review` `{ agentIds }` → `ReviewRunResponse`;
    on success invalidate `multiRunAll`, `reviews(prId)`, `prActiveRuns(prId)`, `prRuns(prId)`);
    `useMultiRun(id)` (GET `/multi-agent-runs/:id`, `refetchInterval` 3000 ms while any column is `running`,
    else off — server status is the source, INSIGHTS:19); `useLatestMultiRun(prId?)` (GET
    `/multi-agent-runs/latest[?pr_id=]`). Types from `@devdigest/shared`.
  - `useFindingAction` onSuccess also invalidates `multiRunAll` (cards in the results view update, AC-25).
  - Remove `useRunReview` / `RunReviewInput` (last consumer removed in T10) and their `index.ts` re-exports
    (edit the existing line only; no new barrel).
  - PR page test: drop the `useRunReview` mock line; add `vi.mock("@/lib/hooks/multi-agent", () => ({ useStartMultiRun: …, useLatestMultiRun: () => ({ data: null }) }))`
    and the `multiAgent` messages to its provider (no new assertions).
- AC: AC-15, AC-20, AC-22, AC-25 (enablers)
- Skills: frontend-architecture, react-best-practices, security, zod (content rule only if zod is imported)
- Depends on: T1
- Acceptance: components never import `@/lib/api`; keys only in `keys.ts`; existing `keys.test.ts` green.
- Tests by: none (L07); existing tests adjusted as listed
- Verify: `./scripts/agent-check.sh client typecheck && ./scripts/agent-check.sh client test related src/lib/hooks/reviews.ts src/lib/hooks/keys.ts`

### T8 [client] Promote RunTraceDrawer to shared + Esc / focus return
- Files: `git mv client/src/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer client/src/components/run-trace/RunTraceDrawer`
  (whole folder incl. tests), `client/src/components/run-trace/RunTraceDrawer/RunTraceDrawer.tsx` (edit),
  `client/src/app/repos/[repoId]/pulls/[number]/page.tsx` (edit: import path),
  moved tests `RunTraceDrawer.test.tsx`, `_components/ProjectContextSection/ProjectContextSection.test.tsx` (edit: messages import path only)
- Change: move unchanged (default export kept); import as `@/components/run-trace/RunTraceDrawer`. In
  RunTraceDrawer add (not in the `@devdigest/ui` Drawer kit — `client/CLAUDE.md` forbids kit internals without
  discussion): on mount remember `document.activeElement`; a `keydown` listener closes on `Escape`; on unmount
  focus the remembered element if it is still connected (AC-24). Message imports in the moved tests become
  `@/../messages/en/runs.json` (as `pr-brief-navigation.test.tsx:10-14`).
- AC: AC-24
- Skills: frontend-architecture (→ `references/examples.md` "promoting to shared"), react-best-practices, security, ux-states-a11y
- Depends on: —  (can start with G2)
- Acceptance: arch:check green (no cross-route import); PR page drawer behaves as before plus Esc / focus return.
- Tests by: none (L07); existing moved tests stay green
- Verify: `./scripts/agent-check.sh client test related src/components/run-trace/RunTraceDrawer/RunTraceDrawer.tsx && ./scripts/agent-check.sh client arch`

### T9 [client] AgentChecklist (agents + estimates + total + run button)
- Files: `client/src/components/multi-agent/AgentChecklist/{AgentChecklist.tsx,helpers.ts,constants.ts,styles.ts,index.ts}` (new),
  `client/messages/en/multiAgent.json` (new; G2 creates it with the `checklist.*` and `picker.*` keys, G3 adds its own sections)
- Change: one component used by the PR picker (T10) and Configure run (T11).
  Props: `{ prId: string | null; onStarted: (multiRunId: string) => void }` (≤ 2 props).
  - Lists **enabled** agents from `useAgents()`; initial selection = all enabled agents (decision, section 8).
    Checkboxes inside `<fieldset disabled={!prId}>` (native disable reaches the kit's `button role="checkbox"`; no kit change; AC-17).
  - Per agent: `≈ <avg s>s · <formatCost(avg cost)>` when `stats.runs > 0`, else "no history" (AC-14).
    `helpers.ts` (pure): `agentEstimate(agent)` → `{ seconds, cost } | null`; `totalEstimate(selected)` →
    `{ seconds: max, cost: sum of known avg costs or null } | null` (agents without history left out). Seconds
    rounded to 1 decimal. Total line `≈ <s>s · <cost> · parallel fan-out`, or "No estimate yet — run these agents once"
    when no selected agent has history.
  - Button "Run multi-agent review (N)" — disabled at N = 0 or `!prId`, `loading` + disabled while pending
    (AC-16, no double submit); on success `onStarted(res.multi_run_id)` (AC-15); on error the `ApiError`
    message in a `role="alert"` line, selection kept (AC-16).
  - No enabled agent → `EmptyState` "Enable agents to run reviews" + cta "Go to Agents" → `/agents` (AC-19).
  - `index.ts`: `export { AgentChecklist } from "./AgentChecklist";`
- AC: AC-14, AC-15, AC-16, AC-17 (checkbox / total / button parts), AC-19
- Skills: frontend-architecture, react-best-practices, security, ux-states-a11y
- Depends on: T7
- Acceptance: all strings via `useTranslations("multiAgent")`; estimate math only in `helpers.ts`; ≤ 200 lines.
- Tests by: none (L07) — follow-up: `helpers.test.ts` for AC-14
- Verify: `./scripts/agent-check.sh client typecheck && ./scripts/agent-check.sh client lint`

### T10 [client] PR page: "Pick agents to run" picker + "Open multi-agent review" link
- Files: `client/src/app/repos/[repoId]/pulls/[number]/_components/AgentPicker/{AgentPicker.tsx,styles.ts,index.ts}` (new),
  `client/src/app/repos/[repoId]/pulls/[number]/_components/RunReviewDropdown/` (delete folder incl. its test — the component is replaced by AC-13),
  `client/src/app/repos/[repoId]/pulls/[number]/_components/PrDetailHeader/PrDetailHeader.tsx` (edit),
  `client/src/app/repos/[repoId]/pulls/[number]/page.tsx` (edit: drop `onRunStart` / `onRunsStarted` props)
- Change: `AgentPicker` = trigger `Button` "Pick agents to run" (`aria-expanded`, `aria-haspopup="dialog"`) +
  panel (local open state; closes on Esc and outside mousedown, focus back to the trigger) containing
  `<AgentChecklist prId={prId} onStarted={(id) => router.push(`/multi-agent-review/${id}`)} />` and a
  "Configure agents…" link to `/agents` (AC-13, AC-15). Header renders `AgentPicker` instead of the dropdown
  and, when `useLatestMultiRun(prId).data` exists, a link "Open multi-agent review" →
  `/multi-agent-review/<id>` (AC-20). Keys under `multiAgent.picker.*`.
- AC: AC-13, AC-15, AC-19 (picker), AC-20
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, ux-states-a11y
- Depends on: T7, T9
- Acceptance: no reference to `RunReviewDropdown` left; existing PR page test green with the T7 mocks.
- Tests by: none (L07)
- Verify: `./scripts/agent-check.sh client full` (G2 final gate)

### T11 [client] Nav item + /multi-agent-review landing + Configure run
- Files: `client/src/vendor/ui/nav.ts` (edit — agreed shared point, append only), `client/src/app/multi-agent-review/page.tsx` (new),
  `client/src/app/multi-agent-review/_components/MultiAgentLanding/{MultiAgentLanding.tsx,index.ts}` (new),
  `client/src/app/multi-agent-review/_components/ConfigureRun/{ConfigureRun.tsx,styles.ts,index.ts}` (new),
  `client/messages/en/multiAgent.json` (edit: `page.*`, `configure.*`)
- Change:
  - nav: append `{ section: "GLOBAL", items: [{ key: "multi-agent", label: "Multi-Agent Review", icon: "Users", href: "/multi-agent-review" }] }`
    (key matches `activeKeyFor`; B appends "CI Runs" here on rebase) (AC-18).
  - `page.tsx` (server component): `<Suspense fallback={…Skeleton}><MultiAgentLanding/></Suspense>` (next-best-practices: `useSearchParams` in a static route).
  - `MultiAgentLanding` (`'use client'`, `AppShell`, one `h1` "Multi-Agent Review"): no enabled agent → the
    empty state (AC-19, via AgentChecklist's empty branch shown at page level: render `EmptyState` when
    `useAgents()` has no enabled agent); `?new=1` → `ConfigureRun`; else `useLatestMultiRun()`: loading →
    skeleton; a run → `router.replace('/multi-agent-review/<id>')`; `null` → `ConfigureRun` (AC-18).
  - `ConfigureRun`: repository select (`useRepos`) + PR select (`usePulls(repoId)`, label `#<n> <title>`, `FormField` labels),
    then `<AgentChecklist prId={selectedPrId} onStarted={(id) => router.push('/multi-agent-review/<id>')}/>` (AC-17, AC-15).
- AC: AC-15, AC-17, AC-18, AC-19
- Skills: frontend-architecture (→ `references/nextjs-architecture.md`), react-best-practices, next-best-practices (→ `suspense-boundaries.md`), security, ux-states-a11y
- Depends on: G2 (T7, T9)
- Acceptance: active nav highlight on both routes; no list of multi-runs.
- Tests by: none (L07)
- Verify: `./scripts/agent-check.sh client typecheck && ./scripts/agent-check.sh client arch`

### T12 [client] Results route shell: header, view switch, states, trace drawer
- Files: `client/src/app/multi-agent-review/[runId]/page.tsx` (new), `client/src/app/multi-agent-review/_components/MultiRunView/{MultiRunView.tsx,helpers.ts,styles.ts,index.ts}` (new),
  `client/src/app/multi-agent-review/_components/TruncatedText/{TruncatedText.tsx,index.ts}` (new), `client/messages/en/multiAgent.json` (edit: `run.*`)
- Change:
  - `[runId]/page.tsx`: thin; reads `runId`, renders `<Suspense><MultiRunView runId={runId}/></Suspense>`.
  - `MultiRunView`: `useMultiRun(runId)`. Loading → `Skeleton`s in the shape of columns; error (non-404) →
    `ErrorState` with Retry (`refetch`); 404 (`ApiError.status === 404`) → `EmptyState` "Multi-agent run not
    found" + cta back to `/multi-agent-review` (AC-28). Header: `h1` "Multi-Agent Review", subtitle, `#<n> <title>`,
    meta `<N> agents · parallel fan-out · <total s>s total · <formatCost(total)>` (`—` when null) (AC-27);
    `Tabs` switch Columns / Tabs (local state, default Columns); "Start new review" → `/multi-agent-review?new=1` (AC-18).
    Body: `ColumnsView` or `TabsView` (T13) + `DisagreementsBlock` (T14). Trace: `?trace=<runId>` search param
    opens `RunTraceDrawer` (T8) with the column's findings, agent name, PR number, `running` (AC-24).
  - `helpers.ts` (pure): `formatSeconds(ms)` → `"8.2"` / `"—"`.
  - `TruncatedText`: `span` with ellipsis styles, `title={full}` (hover), `tabIndex={0}` and on focus shows the
    full text (wraps) until blur (AC-34). One component, used by T13/T14.
- AC: AC-24, AC-27, AC-28, AC-34
- Skills: frontend-architecture, react-best-practices, next-best-practices (→ `suspense-boundaries.md`), security, ux-states-a11y
- Depends on: T11 (same folder), G2 (T7, T8)
- Acceptance: one `h1`; page component only composes.
- Tests by: none (L07)
- Verify: `./scripts/agent-check.sh client typecheck && ./scripts/agent-check.sh client lint`

### T13 [client] Columns view (live) + Tabs + detail view (+ disabled Learn)
- Files: `client/src/app/multi-agent-review/_components/MultiRunView/_components/ColumnsView/{ColumnsView.tsx,styles.ts,index.ts}` (new),
  `client/src/app/multi-agent-review/_components/MultiRunView/_components/TabsView/{TabsView.tsx,styles.ts,index.ts}` (new),
  `client/src/components/findings/FindingCard/FindingCard.tsx` (edit), `client/messages/en/prReview.json` (edit: `finding.learnHint`),
  `client/messages/en/multiAgent.json` (edit: `columns.*`, `tabs.*`)
- Change:
  - `ColumnsView` (AC-21, 22, 23, 33, 34): one column per `AgentColumn`; header = agent name (stored name, AC-33),
    `<s>s · <cost>` (`—` unknown), `CircularScore`, status `Badge` with text Running / Done / Failed / Cancelled
    (never colour-only); running column shows `LiveLogStream` fed by `useRunEvents([run_id])` with an
    `aria-live="polite"` status span; failed / cancelled shows the status text + `error`; findings as mini rows
    (`SeverityBadge`, `TruncatedText` title, `TruncatedText` `file:start_line`); footer "View trace" (sets
    `?trace=`) + "N findings". Row container `overflow-x: auto`, fixed column min-width so > 5 columns scroll
    horizontally. Status flips without reload via T7 polling.
  - `TabsView` (AC-25): `Tabs` with one tab per column (name + score); selected tab: summary, `<s>s · <cost>`,
    "View trace", `FindingCard`s with `onAction` → `useFindingAction` (prId from the multi-run) and `showLearn`.
  - `FindingCard`: new optional prop `showLearn?: boolean` → a disabled `Button` "Learn" (`finding.learn`) with
    hint text `finding.learnHint` = "Available with Memory" (visible text next to it or `title` + `aria-describedby`),
    PR page unchanged (prop absent) (AC-25, D2).
- AC: AC-21, AC-22, AC-23, AC-25, AC-33, AC-34
- Skills: frontend-architecture, react-best-practices, security, ux-states-a11y
- Depends on: T12
- Acceptance: each component ≤ 200 lines (split a private column sub-component into its own folder if needed);
  model text rendered as text / existing `Markdown` only.
- Tests by: none (L07); existing FindingCard tests stay green
- Verify: `./scripts/agent-check.sh client test related src/components/findings/FindingCard/FindingCard.tsx && ./scripts/agent-check.sh client typecheck`

### T14 [client] "Where agents disagree" block
- Files: `client/src/app/multi-agent-review/_components/MultiRunView/_components/DisagreementsBlock/{DisagreementsBlock.tsx,helpers.ts,styles.ts,index.ts}` (new),
  `client/messages/en/multiAgent.json` (edit: `disagree.*`)
- Change: lists every `FindingGroup` as `TruncatedText(file:start_line)` + `TruncatedText(title)` and one take per
  agent (`agent_name` + severity text, "did not flag" or "run failed"); `Toggle` "Show only conflicts" (off by default,
  `ariaLabel` + visible label) filters to groups whose takes, ignoring `run_failed`, are not all equal — `helpers.ts`
  `isConflict(group)` (pure). Empty list → one-line "No findings to compare".
- AC: AC-26, AC-34
- Skills: frontend-architecture, react-best-practices, security, ux-states-a11y
- Depends on: T12
- Acceptance: order exactly as returned by the server (AC-12); no client re-grouping.
- Tests by: none (L07) — follow-up: `helpers.test.ts` for `isConflict`
- Verify: `./scripts/agent-check.sh client full && ./scripts/agent-check.sh shared` (G3 final gate)

## 6. Order & dependencies
T1 → { G1: T2, T3, T6 (parallel-safe in one implementer) → T4 → T5 }  ‖  { G2: T7, T8 → T9 → T10 }
→ G3: T11 → T12 → (T13, T14) → architecture-reviewer → fix loop (≤ 2) → plan-verifier.
File ownership is disjoint between groups: G1 = `server/**` + `server/src/vendor/shared/**` (+ the synced
client copy); G2 = `client/src/lib/hooks/**`, `client/src/components/run-trace/**`, `client/src/components/multi-agent/**`,
PR route files, `pr-brief-navigation.test.tsx`, creates `client/messages/en/multiAgent.json`; G3 = `client/src/vendor/ui/nav.ts`,
`client/src/app/multi-agent-review/**`, `client/src/components/findings/FindingCard/FindingCard.tsx`,
`client/messages/en/prReview.json`, appends to `multiAgent.json` (after G2, so no concurrent edit).

## 7. Test plan
- **No new tests in L07** (user decision). Follow-up tests per `test` AC (written later, spec-first):
  AC-1/2/3/5/6/8/9 → `server/test/multi-run.it.test.ts` (inject + testcontainers, scripted LLM like
  `reviews.it.test.ts`); AC-4 → same file with a delayed fake provider (first event of each run before any
  terminal status); AC-7/10/11/12/32 → `server/test/multi-run-domain.test.ts`; AC-14 →
  `client/src/components/multi-agent/AgentChecklist/helpers.test.ts`.
- Existing tests must stay green; adjustments allowed only: PR page test mocks (T7), moved RunTraceDrawer test
  import paths (T8), deleted `RunReviewDropdown.test.tsx` (T10).
- Final checks: `./scripts/agent-check.sh server full`, `./scripts/agent-check.sh client full`, `./scripts/agent-check.sh shared`;
  AC-30: `git diff --name-only main...HEAD -- ci/ agent-runner/` prints nothing.
- Manual demonstration (main session / user, worktree stack on 3001 / 3000, DB `devdigest_review`): demo PR →
  picker shows 3 agents with estimates → Run (3) → results page: 3 columns Running together → Done / one Failed
  (temporarily wrong model on one agent) → groups + "Where agents disagree" + toggle → View trace (Esc returns
  focus) → Tabs: Accept / Dismiss / Turn into eval case, Learn disabled → nav item → latest run → "Start new
  review" → Configure run → delete an agent and reload (AC-33) → `curl` the three 400 cases (AC-2) and a legacy
  `{agentId}` call (AC-3). Cost ≈ 3 existing review calls on deepseek-v4-flash per run.
- e2e: none.

## 8. Risks, assumptions, open questions
- Concurrency now applies to `{all:true}` too (one code path). Risk: provider rate limits on OpenRouter with N
  parallel calls (N ≤ 3 in the demo); repo-intel context building runs concurrently per agent — its builders are
  stateless (`server/src/modules/reviews/context-builder.ts:66-68`), but concurrent git reads of one clone are
  unverified under load.
- Multi-run creation is not transactional (same as today's `runReview` loop): a DB failure between inserts can
  leave a multi-run with fewer runs. Accepted for simplicity; a `withTransaction` per
  `onion-architecture/references/drizzle.md` §4 is the fix if it ever matters.
- AC-11 (spec rev 3, user decision): failed / cancelled runs take `run_failed`, which `isConflict` ignores.
- Greedy grouping is not transitive (a finding matching two existing groups joins the first; groups are never
  merged afterwards). Deterministic given the sort; documented in T3.
- "No line range" is defined as `start_line < 1 || end_line < start_line` because both columns are NOT NULL.
- `agent_runs.agent_name` is NULL for runs created before the migration; such runs never belong to a multi-run,
  and the fallback is the live agent name or `—`.
- Decision: the checklist preselects all enabled agents (spec leaves the default open; matches the page subtitle
  "every enabled agent in parallel"). Easy to flip in the screenshot round.
- Decision: the picker no longer lists disabled agents (AC-13 says enabled) and drops the merged-PR warning row;
  the existing merged / closed banner in the header stays.
- Decision: results live at `/multi-agent-review/[runId]`; the landing redirects to the latest run, and shows the
  empty state first when no agent is enabled (AC-19 wins over showing an old run).
- Migration number 0027 may collide with feature B's migration; per the spec boundary table B renumbers on rebase.
- The plan file must exist in the worktree (`../devdigest-review/docs/plans/…`) before `/run-plan` — main session
  commits or copies it.
- `next build` is not part of the gates; the `<Suspense>` wrappers prevent the known `useSearchParams` build error.
- Open questions for the user: none (all fixed decisions given; remaining choices decided above).
- Recommendations not yet accepted: (1) move Esc + focus return into the `@devdigest/ui` `Drawer` kit so every
  drawer gets it (needs the kit discussion `client/CLAUDE.md` asks for); (2) after L07, add the follow-up tests in
  section 7 before the spec is marked `implemented`.

## 9. Notes for architecture & security reviewers
- Server layering: new pure file `reviews/multi-run.ts` (domain-like, no I/O); new `repository/multi-run.repo.ts`
  composed by `ReviewRepository`; routes call only `ReviewService`; service has no drizzle import; no
  `container.db` in routes/services; arch baseline must stay `[]`.
- Client layering: `RunTraceDrawer` promoted to `src/components/run-trace/` (second consumer); `AgentChecklist` in
  `src/components/multi-agent/` (PR route + Multi-Agent route); no cross-route `_components` imports; `vendor/ui`
  edited only in `nav.ts` (agreed shared point).
- New inputs: `agentIds` (validated against the workspace's agents in memory → 400; no SQL built from ids),
  `pr_id` query (uuid), `:id` (uuid). Every multi-run read is workspace-scoped (AC-9). Rate limit 10/min on POST kept;
  fan-out bounded by the number of distinct workspace agents.
- Data exposure: the multi-run response returns the same finding fields as `GET /pulls/:id/reviews` plus run
  stats already exposed by `GET /pulls/:id/runs`; no secrets, no prompt text.
- Untrusted text (finding titles / rationale / suggestions, PR title) rendered as React text or the existing safe
  `Markdown`; used in grouping only as data (tokenised), never as HTML or a query.
- No new LLM prompt inputs; API stays bound to 127.0.0.1.

## Implementation log
<!-- filled by implementer -->
