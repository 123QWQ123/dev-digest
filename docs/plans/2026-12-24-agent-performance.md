# Development Plan: Agent Performance and usage stats

- Status: IN PROGRESS        <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 2         <!-- rev 2: user answers recorded; AC-27 and the sidebar highlight added to T1–T4, T9 -->
- Date: 2026-12-24
- Modules: server | client (+ shared contracts)
- Spec: `specs/2026-12-24-agent-performance.md` (SPEC-10 rev 2, Status approved)
- Source assignment (for plan-verifier): `~/Projects/dev-digest-ai-marketplace/.git/info/l08/bonus.txt` + `bonus-design/`. Where they differ from the spec, the spec wins.
- Branch / delivery: `feat/agent-performance`, one PR to `main`, no stacked PRs. The changes in `specs/` belong to this PR; `.claude/launch.json` does not.
- Execution mode: multi-agent   <!-- chosen by the user, 2026-12-24 -->

## 0. Execution mode
- Recommended: multi-agent. 12 tasks (plus one conditional) in two packages with different skill sets; 27 ACs; one contract change that every client task needs.
- Multi-agent grouping, sequential, file ownership disjoint:
  - G1 = T1–T6 (+ conditional T6b) [shared + server]
  - G2 = T7–T9 [client: data layer, shared stats blocks, page] (after G1)
  - G3 = T10–T12 [client: agent tab, skill tab, docs] (after G2)
  - → architecture-reviewer ‖ /code-review → fix rounds (max 2) → plan-verifier
- G2 is not run in parallel with G1: T1 alone leaves server typecheck red until T4, and the client uses the real contracts.
- Single-agent pass: T1 → … → T12 in one implementer run (writes the tests) → architecture-reviewer ‖ /code-review → fix rounds → plan-verifier.

## 1. Goal & done criteria
One page compares all agents of the workspace by accept rate, cost, duration and activity. The page and both Stats tabs share
one period choice and one set of counting rules, and every total leads to its runs. Done = every AC in section 1a is met and
verified, the performance target is measured on a separate database, and the agent / skill cards return the same 30-day,
local-only numbers as before.

## 1a. Traceability (AC → task → test → commit)
Test files: **S-dom** `server/test/agent-stats-domain.test.ts` · **S-it** `server/test/agent-performance.it.test.ts` ·
**Sk-it** `server/test/skills.it.test.ts` · **C-blocks** `client/src/components/stats/*.test.tsx` ·
**C-page** `client/src/app/agent-performance/_components/AgentPerformanceView/AgentPerformanceView.test.tsx` ·
**C-agent** `…/AgentEditor/_components/StatsTab/StatsTab.test.tsx` · **C-skill** `…/SkillsView/_components/StatsTab/StatsTab.test.tsx`

| AC-ID | Tasks | Test(s) that verify it | Commit |
|---|---|---|---|
| AC-1 | T1, T2, T4, T5, T7–T11 | S-it "AC-1: a run 2 days old counts for 7, not for 1" (page, agent, skill); C-page, C-agent, C-skill "AC-1: picking 7 days requests period=7 and shows its numbers" | |
| AC-2 | T8, T9–T11 | C-blocks "AC-2: missing / 14 / abc → 30; picking writes ?period= and keeps other params" | |
| AC-3 | T1, T4, T5 | S-it "AC-3: period=2, empty, repeated → 422 validation_error" on all four endpoints | |
| AC-4 | T3, T4 | S-it "AC-4: CI and local runs count on the page and agent stats; cards stay local-only" | |
| AC-5 | T1–T4, T8–T10 | S-dom + S-it "AC-5: unknown cost left out, counted"; C-page, C-agent "AC-5: 2 runs without cost next to the total" | |
| AC-6 | T5, T8–T11 | C-blocks "AC-6: 0/1 → 0% (0/1) small sample; 4 yes, 5 no; none → —"; one case each in C-page, C-agent, C-skill | |
| AC-7 | T9 | `client/src/components/app-shell/helpers.test.ts` "AC-7: GLOBAL has Agent Performance, active on /agent-performance" | |
| AC-8 | T2, T4, T9 | S-dom "AC-8: pooled accept rate, most runs, tie by name"; C-page | |
| AC-9 | T2–T4, T9 | S-dom + S-it "AC-9: signed difference; null without a known previous cost"; C-page (+, −, absent) | |
| AC-10 | T2–T4, T9 | S-it "AC-10: only agents with a counted run"; C-page columns | |
| AC-11 | T2, T9 | S-dom "AC-11: rate desc, no rate last, then runs, then name"; C-page keeps the server order | |
| AC-12 | T9 | C-page "AC-12: name and View link to ?tab=stats&period=7" | |
| AC-13 | T2–T4, T9 | S-dom "AC-13: split by agent and by the run's model, high to low"; C-page | |
| AC-14 | T2–T4, T9 | S-it "AC-14: deleted agent's runs in deleted_agents, rows add up to the total"; C-page "last row, no link" | |
| AC-15 | T3, T4, T10 | S-it "AC-15: top 5, share of local runs, unlinked skill stays"; C-agent | |
| AC-16 | T2–T4, T10 | S-dom "AC-16: 6×4h, 7×1d, 5 buckets for 30d with the oldest 2 days"; S-it with CI severity counts; C-agent table text | |
| AC-17 | T3, T4, T10 | S-it "AC-17: local findings per category"; C-agent "count and share" | |
| AC-18 | T1, T3, T4, T7, T10 | S-it "AC-18: 45 runs → 20 / 20 / 5, newest first, no duplicates with equal times"; C-agent "Show more adds 20" | |
| AC-19 | T10 | C-agent "AC-19: View trace opens the run trace drawer with that run's findings" | |
| AC-20 | T3, T10 | S-it (link returned); C-agent "AC-20: CI row has Open in GitHub, no View trace; without a link neither" | |
| AC-21 | T11 | C-skill "AC-21: Open → ?tab=stats&period=7" | |
| AC-22 | T7, T8, T9, T10 | `client/src/lib/hooks/ci.test.tsx` "AC-22: refresh then stats refetched"; C-page, C-agent button present, disabled while pending | |
| AC-23 | T8, T9, T10 | C-blocks "AC-23: rejected or unreachable repo → alert text"; C-page "numbers stay" | |
| AC-24 | T9–T11 | C-page, C-agent, C-skill "AC-24: skeleton on first load" | |
| AC-25 | T9–T11 | C-page, C-agent, C-skill "AC-25: error with Retry, period choice still works" | |
| AC-26 | T9 | C-page "AC-26: empty text, link to Pull Requests, period choice usable" | |
| AC-27 | T1–T4, T9 | S-dom "AC-27: 6×4h, 7×1d, 30×1d, zeros kept"; S-it "AC-27: local, CI and deleted-agent runs counted, points add up to total runs"; C-page "AC-27: line with the same numbers as text; no line for one run" | |

Edge cases:

| Edge case | Task → test |
|---|---|
| Free model $0.00, unknown "—" | T2 S-dom, T9 C-page (`formatCost` already does it, `client/src/components/run-cost/helpers.ts:9`) |
| No decided findings → "—" | T8 C-blocks |
| One run: no trend line | T10 C-agent (existing `trend.length < 2` branch) |
| All known costs 0: names with $0.00, no ring | T9 C-page |
| Shared highest run count: first by name | T2 S-dom |
| Renamed agent: one row, current name | T3/T4 S-it |
| Several models: one row, separate model parts | T2 S-dom |
| CI run without tokens / duration: "—", out of the average | T3 S-it, T10 C-agent |
| CI run without severity counts | T3 S-it |
| Skill unlinked keeps past runs; deleted skill disappears | T3 S-it (`run_skills.skill_id` cascades, `server/src/db/schema/runs.ts:72`) |
| Sync CI pressed twice | T8 C-blocks |
| Long agent name: ellipsis + tooltip | T9 C-page (`title`) |

## 2. Scope
- In scope: `GET /agents/performance`, period and new fields on agent and skill stats, a paged run history endpoint, the page, both Stats tabs, Sync CI there, a measuring script.
- Out of scope: everything in the spec's Non-goals; the PR page; the CI Runs page UI; MCP server (it reads `GET /agents`, not the stats routes); e2e flows.
- Added by the user outside the spec (2026-12-24): the sidebar highlight of CI Runs and Eval Dashboard (T9).
- No new dependency. No migration unless T6 misses its target (T6b).
- **Never touch the dev database**: no `db:migrate`, `db:seed`, scripts or SQL against `DATABASE_URL`. Tests and the measuring script start their own testcontainer.

## 3. Context read
| Source | Key constraint / fact |
|---|---|
| `server/INSIGHTS.md` | Cost NULL = unknown, 0 = free, never coalesce; grep the contracts before inventing one; services get no `db`, compose builds the repository; no prettier on server; migrations: `db:generate` can hang without a TTY; `agent-check` with a wrong path prints green, so check "N passed" > 0 |
| `client/INSIGHTS.md` | Keys only in `lib/hooks/keys.ts`; only `import type` from `@devdigest/shared` (values break the page at runtime); a server page must not import the `@devdigest/ui` barrel; `role="status"` stays mounted; page tests need `useSearchParams` on a store; `vi.mock` matches the exact specifier; `Object.hasOwn` or `Map` for keys from data |
| `server/src/modules/agents/repository.ts:383-477`, `service.ts:71-97` | Cards and the Stats tab share `runAggregates` / `findingAggregates`; `source = 'local'` at `:401` and `:468` |
| `server/src/modules/skills/repository.ts:277-345` | Skill usage is local-only (`:290`) and already takes `windowDays` |
| `server/src/modules/ci/repository.ts:139-193` | A CI run = `agent_runs` (source ci, `pr_id` NULL, no tokens) + `ci_runs` (PR number, link, severity counts); no result → status `failed` |
| `server/src/modules/ci/service.ts:197-220` | `POST /ci/refresh` answers 200 even when GitHub is down: the repos are in `unreachable` |
| `server/src/modules/ci/domain/ingest.ts:47` | Stored links always start with `https://github.com/` |
| `server/src/vendor/shared/contracts/productionize.ts:140-187` | `AgentPerf`, `AgentPerfRow`, `PerfCostSegment` exist; `agent_id` is not nullable |
| `server/src/vendor/shared/contracts/observability.ts:94`, `knowledge.ts:176-199` | `AgentStats`, `STATS_WINDOW_DAYS`, `SkillStats` |
| `server/src/db/schema/reviews.ts`, `runs.ts` | No index on `reviews.run_id`, `findings.review_id`, `agent_runs(workspace_id, ran_at)` |
| `server/src/app.ts:140-150` | Zod query failure → 422 `validation_error` |
| `server/src/modules/reviews/repository/review.repo.ts:128,141` | Accept clears dismiss and back, so decided = accepted + dismissed |
| `client/src/lib/hooks/ci.ts:77`, `agents.ts:25`, `skills.ts:40`, `reviews.ts:145-157` | Hooks and invalidations to extend |
| `client/src/components/app-shell/helpers.ts:37` | The active key `agent-performance` is already mapped |
| `client/messages/en/agentPerformance.json` | An older unused draft of the page texts; rewrite it |
| `client/src/components/multi-agent/AgentChecklist/helpers.ts:15` | SPEC-08 estimates read `agent.stats` of `GET /agents` |
| `bonus-design/agent-performance-N11.js`, `sheet_bonus_1.jpg`, `sheet_bonus_2.jpg` | Layout of the page and tabs |
| `.claude/skills/onion-architecture/SKILL.md` + `references/layers-and-placement.md`, `references/drizzle.md` | Pure rules in `domain/`; `repository/*.repo.ts` is infra; `compose.ts` builds; rows never reach HTTP |
| `.claude/skills/frontend-architecture/SKILL.md` + `references/nextjs-architecture.md` | Promote at the second consumer; thin page; no strings in JSX |
| `.claude/skills/fastify-best-practices/SKILL.md` + `rules/schemas.md` | Schema on the route (this repo: Zod, not TypeBox) |
| `.claude/skills/drizzle-orm-patterns/SKILL.md` + `references/queries-joins-aggregations.md`, `references/migrations.md` | Keyset paging; aggregates |
| `.claude/skills/postgresql-table-design/SKILL.md` | FK columns need manual indexes (T6b) |
| `.claude/skills/{zod,typescript-expert,security,react-best-practices,react-testing-library,unit-testing}/SKILL.md` | Enums for fixed values; URL state in the URL; fixed clock and boundary fakes in unit tests |
| `.claude/skills/next-best-practices/SKILL.md` + `suspense-boundaries.md`, `hydration-error.md` | `useSearchParams` on a static route needs Suspense |

## 4. Affected modules & contracts
Edit `server/src/vendor/shared` only, then `./scripts/check-shared.sh --fix`. All additions; nothing removed or renamed.

```ts
// knowledge.ts, next to STATS_WINDOW_DAYS
export const StatsPeriod = z.enum(['1', '7', '30']);              // days, as it is in the URL
export const StatsPeriodQuery = z.object({ period: StatsPeriod.default('30') });
// SkillStats +  accepted: int, dismissed: int                    (window_days already says the period)

// observability.ts — AgentStats +
period_days: int
runs_without_cost: int
top_skills: { skill_id: string; name: string; runs: int; share: number /* 0..1 of local counted runs */ }[]  // max 5
severity_buckets: { from: ISO; to: ISO; CRITICAL: int; WARNING: int; SUGGESTION: int }[]                    // oldest → newest
findings_by_category: CategoryCount[]                             // local findings, high → low

// observability.ts — run history
AgentRunHistoryQuery = StatsPeriodQuery.extend({ cursor: z.string().uuid().optional() })
AgentRunHistoryItem  = { run_id, ran_at, source: 'local' | 'ci', pr_id: string | null, pr_number: int | null,
                         tokens: int | null, cost_usd: number | null, findings: int | null, github_url: string | null }
AgentRunHistoryPage  = { items: AgentRunHistoryItem[]; next_cursor: string | null }

// productionize.ts
AgentPerfRow    + runs_without_cost: int
PerfCostSegment + key: string | null    // agent id or model; null = "Deleted agents" / unknown model (label is '' then, the client names it)
AgentPerf       + period_days: int, deleted_agents: DeletedAgentsPerf | null
DeletedAgentsPerf = AgentPerfRow.pick({ runs, accepted, dismissed, accept_rate, total_cost_usd, avg_cost_usd,
                                        runs_without_cost, avg_latency_ms, last_run_at })
AgentPerf.summary + accepted: int, dismissed: int, runs_without_cost: int, cost_delta_usd: number | null,
                    most_active_runs: int | null,
                    runs_over_time: { from: ISO; to: ISO; runs: int }[]   // oldest → newest, AC-27
```

- Routes: `GET /agents/performance?period=` → `AgentPerf` · `GET /agents/:id/stats?period=` → `AgentStats` ·
  `GET /agents/:id/stats/runs?period=&cursor=` → `AgentRunHistoryPage` · `GET /skills/:id/stats?period=` → `SkillStats`.
  Unknown agent / skill or one of another workspace → 404.
- DB tables: read only (`agent_runs`, `ci_runs`, `reviews`, `findings`, `run_skills`, `skills`, `agents`, `pull_requests`).
- Client: new route `/agent-performance`; Stats tabs of `/agents/:id` and `/skills/:id`.

**Fixed decisions (the implementer does not re-decide them)**
1. **Clock.** The new stats service takes `now: () => Date` (default `() => new Date()`), reads it once per request, and passes `from` to the repository. `from = now − days × 24 h`. No upper bound on `ran_at`: a run stamped slightly ahead of the API clock belongs to the newest interval.
2. **Counted run** = `workspace_id`, `status = 'done'`, `ran_at >= from`. One shared SQL fragment for every query, so all numbers use the same rule.
3. **One usage query** grouped by `(agent_id, model)` returning sums and counts (not averages). Rows, totals, averages and both cost splits are folded from it in the domain, so they always add up.
4. **Finding fields stay local-only** (`findings_total`, `pending`, `findings_by_severity`, `findings_by_category`, accept rate); `avg_findings_per_run` = local findings ÷ local runs. Only `severity_buckets` also adds the severity counts of CI runs, and the severity panel's total is the sum of its buckets.
5. **Paging** by cursor = the last run's id; SQL compares `(ran_at, id)` with that run's row (looked up inside the same agent and workspace). An ISO timestamp cursor would lose microseconds. Page size 20, read 21 to know whether there is more. An unknown cursor gives an empty page.
6. **Period change shows a skeleton**, not the old numbers under the new period (no `keepPreviousData`). A background refetch keeps the numbers on screen.
7. **Sync CI failure** = the request was rejected **or** `unreachable` is not empty. Stats are reloaded after every answered request, because other repositories may have been imported.
8. **External I/O**: none new. `POST /ci/refresh` keeps its limits: 60 s per installation, 30 runs per installation (`server/src/modules/ci/constants.ts`). The client waits; the button stays disabled.
9. **Existing `trend` fields**: `AgentStats.trend` = scores of the last 20 local counted runs *inside the period*. `AgentPerfRow.trend` = findings of the agent's last 10 counted runs (part of the contract; the page does not draw it).

## 5. Tasks

### T1 [shared] Contracts
- Files: `server/src/vendor/shared/contracts/{knowledge,observability,productionize}.ts` (edit); `client/src/vendor/shared/**` (only by the sync script); `client/src/app/skills/_components/SkillsView/_components/StatsTab/StatsTab.test.tsx` (edit: add `accepted` / `dismissed` to its two fixtures so client typecheck stays green)
- Change: section 4. Check that no new name collides in `index.ts` (`export *`).
- AC: enables AC-1, AC-3, AC-5, AC-6, AC-13 – AC-18, AC-27
- Skills: zod (→ references/schema-use-enums.md, references/refine-defaults.md, references/object-pick-omit.md), typescript-expert, react-testing-library
- Depends on: —
- Acceptance: shared copies identical; `StatsPeriodQuery` gives `'30'` for a missing value and rejects `2`, empty and arrays.
- Tests by: implementer (`server/test/contracts.test.ts`: the period schema)
- Verify: `./scripts/agent-check.sh shared`, `./scripts/agent-check.sh server test test/contracts.test.ts`. Server typecheck is red until T4.

### T2 [server] Pure stats rules
- Files: `server/src/modules/agents/domain/stats.ts` (new), `server/src/modules/agents/constants.ts` (edit), `server/test/agent-stats-domain.test.ts` (new)
- Change: input row types (declared here, imported by the repository) and pure functions: `periodStart`, `previousPeriod` = `[from − length, from)`, `bucketPlan` (interval and count: 4 h × 6, 1 day × 7, 7 days × 5), `toSeverityBuckets` (age index → oldest-first intervals with zeros, indexes outside clamped, the oldest `from` cut at the period start), `runLinePlan` (AC-27: 4 h × 6, 1 day × 7, 1 day × 30) and `toRunLine` (same index rules as `toSeverityBuckets`; share the index code), `foldAgentPerf` (rows, `deleted_agents`, summary, cost splits), `compareAgentRows` (AC-11), `foldAgentStats`. Move `ratio` / `sumFindings` / `toAgentStats` here from `helpers.ts`; `agentCardStats` stays in `helpers.ts` and imports them, so nothing is copied.
- Rules: cost sums are null when no run has a known cost; parts with cost 0 stay in the split, parts with only unknown cost are left out; "Deleted agents" takes its place by value in the split but is always the last table row; runs with `agent_id` NULL are never "most active"; names compared with `localeCompare(…, 'en')`. `cost_delta_usd` = known cost now − known cost before; null when the previous period has no run with known cost **or** the current one has none (spec D5).
- AC: AC-5, AC-8, AC-9, AC-11, AC-13, AC-14, AC-16, AC-27
- Skills: onion-architecture, typescript-expert, security, unit-testing
- Depends on: T1
- Acceptance: no I/O and no import of repository or service; every rule above has a case with a fixed `now`.
- Tests by: implementer (S-dom cases of section 1a)
- Verify: `./scripts/agent-check.sh server test test/agent-stats-domain.test.ts`

### T3 [server] Stats queries
- Files: `server/src/modules/agents/repository/stats.repo.ts` (new), `server/test/agent-performance.it.test.ts` (new)
- Change: `AgentStatsRepository(db)`, every method takes `workspaceId` and `from`: `runUsage` (by agent and model, with the current agent name / provider / model by LEFT JOIN; optional `agentId`), `knownCostBetween(prevFrom, from)` (sum and count of known), `findingUsage` (by agent and severity, local runs only), `recentFindingCounts` (last 10 per agent), `runsByInterval(now, intervalMs)` (all counted runs of the workspace: local, CI, deleted agents), and for one agent `findingCategories`, `severityByInterval(now, intervalMs)` (local findings UNION ALL `ci_runs` severity columns, NULL adds nothing), `skillUsage` (join `run_skills` + `skills`, local runs, share desc then name, 5), `recentScores` (20, local, inside the period), `runHistory(cursor)`.
- History row: PR number from `pull_requests` for local and from `ci_runs.pr_number` for CI; tokens = in + out, null when both are null; link from `ci_runs.github_url`. A deleted PR gives nulls.
- Bind all values through `sql` parameters. Dates go in as `toISOString()` with `::timestamptz`.
- AC: AC-4, AC-5, AC-9, AC-10, AC-13 – AC-18, AC-20, AC-27
- Skills: onion-architecture (→ references/drizzle.md), drizzle-orm-patterns (→ references/queries-joins-aggregations.md), typescript-expert, security
- Depends on: T1, T2
- Acceptance: an agent of another workspace, `failed` and `cancelled` runs never appear; a CI run adds to runs, cost and duration.
- Tests by: implementer (S-it, own container; insert runs with `ran_at` hours away from the period borders, borders are covered in S-dom)
- Verify: `./scripts/agent-check.sh server test test/agent-performance.it.test.ts` (check "N passed" > 0)

### T4 [server] Stats service and routes
- Files: `server/src/modules/agents/stats-service.ts` (new), `compose.ts`, `routes.ts`, `service.ts`, `repository.ts`, `helpers.ts` (edit), `server/README.md` (edit: API map + a short route table), `server/test/agent-performance.it.test.ts` (edit)
- Change: `AgentStatsService(agents: Pick<AgentsRepository, 'getById'>, repo, now)` with `performance`, `stats`, `runHistory`; `createAgentStatsService(container)` in compose. Three routes with query and response schemas; `/agents/performance` is registered beside `/agents/:id` (the router prefers the static path). Queries of one request run in `Promise.all`.
- Remove `AgentsService.stats`, `recentRuns` and the now unused `agentId` parameters of `runAggregates` / `findingAggregates`. **Do not change their SQL**: `GET /agents` keeps 30 days and `source = 'local'`.
- AC: AC-1, AC-3, AC-4, AC-5, AC-8 – AC-10, AC-13 – AC-18, AC-27
- Skills: onion-architecture, fastify-best-practices (→ rules/schemas.md; Zod instead of TypeBox), zod, typescript-expert, security, drizzle-orm-patterns
- Depends on: T2, T3
- Acceptance: without `period` the answer covers 30 days; a CI run changes `/agents/:id/stats` but not `stats` of `GET /agents`; 404 across workspaces.
- Tests by: implementer (S-it through `app.inject`)
- Verify: `./scripts/agent-check.sh server`, `./scripts/agent-check.sh server test test/skills.it.test.ts`

### T5 [server] Period for skill stats
- Files: `server/src/modules/skills/{routes,service,helpers}.ts` (edit), `server/test/skills.it.test.ts` (edit)
- Change: `StatsPeriodQuery` on `GET /skills/:id/stats`, days passed to the existing `runUsage` / `findingUsage`; return `accepted` / `dismissed`. No SQL change; the list keeps `STATS_WINDOW_DAYS`.
- AC: AC-1, AC-3, AC-6
- Skills: onion-architecture, fastify-best-practices, zod, typescript-expert, security
- Depends on: T1
- Acceptance: skill stats and cards still leave CI runs out; an old run counts for 30 and not for 7.
- Tests by: implementer (Sk-it: AC-1, AC-3 and "CI runs stay out of skill stats"; extend the existing stats case with accepted 1, dismissed 1)
- Verify: `./scripts/agent-check.sh server test test/skills.it.test.ts`

### T6 [server] Measure the performance target
- Files: `server/scripts/agent-performance-bench.ts` (new)
- Change: starts its own container with `startPg()` from `test/helpers/pg.ts`, builds the app on that handle with mock adapters, inserts 10 000 done runs (5 % CI, several agents and models, all within 30 days) and 50 000 findings with realistic text length in batches, runs `ANALYZE`, calls `GET /agents/performance?period=30` once to warm up and 10 times measured, prints median and maximum, always stops the container. It must not read `DATABASE_URL` or load `.env`; the header comment says so.
- AC: the Performance line of "Non-functional" (analysis)
- Skills: typescript-expert
- Depends on: T4
- Acceptance: maximum of the 10 calls ≤ 500 ms; numbers written to the run file and the PR body.
- Tests by: none (measurement)
- Verify: `cd server && pnpm exec tsx scripts/agent-performance-bench.ts`

### T6b [server] Indexes — ONLY if T6 is over 500 ms (user decision Q3)
- Files: `server/src/db/schema/{runs,reviews}.ts` (edit), one generated migration in `server/src/db/migrations/`
- Change: B-tree indexes `reviews(run_id)`, `findings(review_id)`, `agent_runs(workspace_id, ran_at)`. Generate with `pnpm db:generate`, never by hand. Repeat T6. **Do not apply it to the dev database**: the user runs `pnpm db:migrate` himself.
- AC: Performance
- Skills: postgresql-table-design, drizzle-orm-patterns (→ references/migrations.md), onion-architecture, typescript-expert, security
- Depends on: T6
- Acceptance: the SQL holds only three `CREATE INDEX`; T6 passes. Otherwise mark the task `skipped (T6 within target)`.
- Tests by: none
- Verify: `./scripts/agent-check.sh server test test/agent-performance.it.test.ts`

### T7 [client] Data layer
- Files: `client/src/lib/hooks/{keys,agents,skills,ci,reviews,index}.ts` (edit), `keys.test.ts` (edit), `ci.test.tsx` (new)
- Change: keys `agentPerf(period)`, `agentPerfAll()`, `agentStats(id, period)`, `agentStatsRuns(id, period)` under the `agent-stats` prefix, `skillStats(id, period)`. Hooks `useAgentPerformance(period)`, `useAgentStats(id, period)`, `useSkillStats(id, period)`, `useAgentRunHistory(id, period)` (`useInfiniteQuery`, page param = `next_cursor`). `useCiRefresh.onSuccess` also invalidates `agentStatsAll` and `agentPerfAll`. Finding actions, agent update and agent delete also invalidate `agentPerfAll`.
- AC: AC-1, AC-18, AC-22
- Skills: frontend-architecture, react-best-practices, security, react-testing-library, unit-testing
- Depends on: T1
- Acceptance: every request carries `period`; prefixes match all periods.
- Tests by: implementer (AC-22; key prefixes)
- Verify: `./scripts/agent-check.sh client test src/lib/hooks/ci.test.tsx src/lib/hooks/keys.test.ts`

### T8 [client] Shared stats blocks
- Files in `client/src/components/stats/`: `period.ts`, `useStatsPeriod.ts`, `PeriodPicker.tsx`, `AcceptRate.tsx`, `TotalCost.tsx`, `SyncCiButton.tsx` and tests (new); `CategoryDonut.tsx`, `StatTile.tsx`, `helpers.ts`, `helpers.test.ts`, `index.ts`, `styles.ts` (edit). `client/messages/en/stats.json` (new). `…/AgentEditor/_components/StatsTab/helpers.ts` + `helpers.test.ts` (delete: move `formatLatency` to `components/stats/helpers.ts`, now used by two routes, and fix the import in `StatsTab.tsx`). `client/src/lib/github-urls.ts` (edit: receives `safeHttpUrl`), `client/src/components/ci/CiRunsTable/{helpers.ts,helpers.test.ts,CiRunsTable.tsx}` (edit: import it from there).
- Change:
  - `parsePeriod(value)` → `"1" | "7" | "30"`; mirror the values locally, only `import type` from shared.
  - `useStatsPeriod()` reads `?period`, writes with `router.replace(…, { scroll: false })` and keeps the other parameters.
  - `PeriodPicker`: group with a label and three `Button`s "1 day", "7 days", "30 days", `aria-pressed`.
  - `AcceptRate({ rate, accepted, dismissed })`: "—" without decisions; for 1–4 decided "0% (0/1)" + "small sample"; otherwise "74%". The threshold is one constant.
  - `TotalCost`: `formatCost` + "{n} runs without cost" (ICU plural) as visible text, not only in a tooltip.
  - `SyncCiButton`: `useCiRefresh`, disabled and loading while pending; an always mounted `role="status"` region for the result ("CI runs synced: {n} new"); failure (decision 7) as `role="alert"` "Could not sync CI runs. Try again."
  - `CategoryDonut` gets an optional value formatter (count and share); default unchanged.
- AC: AC-2, AC-5, AC-6, AC-22, AC-23
- Skills: frontend-architecture, react-best-practices, security, react-testing-library, unit-testing
- Depends on: T7
- Acceptance: named exports only; no literal user text in JSX; SyncCiButton is never shown on the skill tab.
- Tests by: implementer (AC-2, AC-6, AC-23, disabled while pending; moved helper tests stay green)
- Verify: `./scripts/agent-check.sh client`

### T9 [client] Agent Performance page
- Files: `client/src/app/agent-performance/page.tsx` (new); `_components/AgentPerformanceView/` with `AgentPerformanceView.tsx`, `index.ts`, `styles.ts`, `helpers.ts`, `AgentPerformanceView.test.tsx`, `_components/{SummaryCards,AgentTable,CostSplit}/` each with `index.ts` (new); `client/src/vendor/ui/nav.ts` (edit); `client/src/vendor/ui/charts/Donut.tsx` (edit: legend label with ellipsis and `title`, nothing else); `client/messages/en/agentPerformance.json` (rewrite); `client/src/components/app-shell/{helpers.ts,helpers.test.ts}` (edit)
- Change:
  - Route: thin server page, `Suspense` with `Skeleton` from `@devdigest/ui/primitives` (never the barrel).
  - Nav: GLOBAL, after Multi-Agent Review: key `agent-performance`, label "Agent Performance", icon `Activity`.
  - Sidebar highlight (user request, no AC): in `activeKeyFor`, `/evals` → `evals` (was `eval`) and `/ci` → `ci-runs` (was only `/ci-runs`), so both match the keys in `nav.ts`. Test both, and that `/agent-performance` still gives `agent-performance`.
  - Header: title, subtitle, `PeriodPicker`, `SyncCiButton`; always visible, also while loading, on error and when empty.
  - Total runs line (AC-27): reuse an existing chart in `client/src/vendor/ui/charts/` if one fits, no new dependency; the same numbers as visually hidden text; no line when the period has one run.
  - Cards: total runs · total cost with the signed difference ("+$0.21" / "−$0.05") and its text "vs previous {period}" · accept rate · most active agent with its run count.
  - Table: real `<table>` with `th scope="col"`; columns of AC-10 plus "View"; name and View are `Link`s to `/agents/:id?tab=stats&period=…`; last run relative (`useFormatter().relativeTime`) with the absolute time in `title`; server order kept; last row "Deleted agents" without a link.
  - Cost split: two panels; ring only when the sum is above 0, otherwise the list of names with "$0.00"; a null `key` is named by the client ("Deleted agents" / "Unknown model"); no known cost → a short text.
  - Empty (`summary.runs === 0`): "No completed runs in this period" and a `Link` to `/repos/:repoId/pulls` of the active repo (`useActiveRepo`), `/` without a repo.
  - Error only when there is no data; a failed refetch keeps the numbers.
- AC: AC-1, AC-2, AC-5 – AC-14, AC-22 – AC-27
- Skills: frontend-architecture (→ references/nextjs-architecture.md), next-best-practices (→ suspense-boundaries.md, hydration-error.md), react-best-practices, security, react-testing-library, unit-testing
- Depends on: T7, T8
- Acceptance: section 1a rows of C-page; no component over about 200 lines; severity, sign and category never by colour alone.
- Tests by: implementer (C-page; stub `fetch`, real hooks, `next/navigation` on a store, `Donut` stubbed as in the skill StatsTab test)
- Verify: `./scripts/agent-check.sh client`

### T10 [client] Agent Stats tab
- Files: `client/src/app/agents/[id]/_components/AgentEditor/_components/StatsTab/` — `StatsTab.tsx`, `constants.ts`, `styles.ts` (edit), `StatsTab.test.tsx`, `_components/{TopSkills,SeverityOverTime,RunHistory}/` each with `index.ts` (new); `client/messages/en/agents.json` (edit); `client/src/app/agents/[id]/page.tsx` (edit)
- Change:
  - Header row with `PeriodPicker` and `SyncCiButton`, always visible. Tiles: runs, accept rate, average cost, average duration, total cost. Texts lose "30d" and "Last 30 days" and name the chosen period; the footnote says that CI runs count, findings and accept rate are local.
  - `TopSkills`: `BarRow` per skill with the percentage; a text when there is none.
  - `SeverityOverTime`: stacked bars from plain elements (`aria-hidden`), a legend, and a visible table with the same numbers per interval. Interval labels in local time: hours for 1 day, dates otherwise.
  - Categories: `CategoryDonut` with "7 · 58%".
  - Review score trend stays.
  - `RunHistory`: table with time, PR, tokens, cost, findings, source (`local` / `CI`), action; "Show more" while there is a next cursor, disabled while loading; own error line with Retry, loaded rows stay. Local: "View trace" opens `RunTraceDrawer`; its findings come from `usePrReviews(pr_id)` filtered by `run_id`, otherwise the drawer would claim there are none. CI: "Open in GitHub" through `safeHttpUrl`, `target="_blank" rel="noopener noreferrer"`.
  - `page.tsx`: choosing another agent in the left list keeps `period`.
- AC: AC-1, AC-2, AC-4 – AC-6, AC-15 – AC-20, AC-22 – AC-25
- Skills: frontend-architecture, next-best-practices (→ hydration-error.md), react-best-practices, security, react-testing-library, unit-testing
- Depends on: T8 (after T9 in the same package)
- Acceptance: section 1a rows of C-agent; the drawer returns focus to the button (it already does).
- Tests by: implementer (C-agent)
- Verify: `./scripts/agent-check.sh client`; filter by name (`StatsTab`), because vitest reads `[id]` in a path as a pattern

### T11 [client] Skill Stats tab
- Files: `client/src/app/skills/_components/SkillsView/_components/StatsTab/{StatsTab.tsx,StatsTab.test.tsx}`, `client/src/app/skills/_components/SkillsView/SkillsView.tsx`, `client/messages/en/skills.json` (edit)
- Change: `PeriodPicker` (no Sync CI), `AcceptRate` with counts, "Open" → `/agents/:id?tab=stats&period=…`, states of AC-24 / AC-25 with the picker visible. `SkillsView.open` keeps `period` when a tab or skill changes. The footnote adds that CI runs are not counted, because they do not record skills.
- **Existing test to change:** `StatsTab.test.tsx:58` expects `/agents/a1?tab=skills` → `/agents/a1?tab=stats&period=30`; the file also needs a `next/navigation` mock and the `stats` messages.
- AC: AC-1, AC-2, AC-6, AC-21, AC-24, AC-25
- Skills: frontend-architecture, next-best-practices, react-best-practices, security, react-testing-library, unit-testing
- Depends on: T8
- Acceptance: "used by" stays the list of current links (not a number of the period).
- Tests by: implementer (C-skill)
- Verify: `./scripts/agent-check.sh client`

### T12 [docs] Client README
- Files: `client/README.md` (edit): the route in the map and 5–8 lines on the page, the `period` parameter and `components/stats`
- AC: — (documentation of AC-7 – AC-23)
- Skills: mermaid-diagram
- Depends on: T9, T10, T11
- Acceptance: describes only what the code does and links to the spec.
- Tests by: none
- Verify: `git diff --stat client/README.md`

## 6. Order & dependencies
T1 → T2 → T3 → T4 → T6 → (T6b if needed) · T5 after T1 (same group) · G1 → T7 → T8 → T9 → T10 → T11 → T12

## 7. Test plan
- Tests per AC: section 1a, written by the implementer from the spec before the code of the task, named with the AC-ID.
- **Tests of the old SPEC-09 AC-61 behaviour:** none exist for agent stats. The `AC-61` names in `server/test/evals*.test.ts` and `client/src/components/evals/**` belong to SPEC-06 and stay. Expected edits to existing tests: the skill `StatsTab.test.tsx` (T1, T11), `skills.it.test.ts` (T5, extended), `keys.test.ts` (T7), `app-shell/helpers.test.ts` (T9), moved helper tests (T8). `skills.it.test.ts:435` (agent stats of a local run) must pass unchanged.
- New guard for what must not change: S-it "AC-4: … cards stay local-only" and Sk-it "CI runs stay out of skill stats". The PR page is untouched, because CI runs keep `pr_id` NULL.
- Unit tests with a fixed clock (`now` injected on the server, fake system time on the client). Client tests build expected dates without assuming a time zone.
- Final checks: `./scripts/agent-check.sh server`, `./scripts/agent-check.sh client`, `./scripts/agent-check.sh shared`.
- Integration: `test/agent-performance.it.test.ts`, `test/skills.it.test.ts`.
- e2e: none. Manual check on the running stack by the main session: the page, both tabs, three periods, one trace, keyboard only, 320 px width. Reading only; "Sync CI" writes imported runs to the dev database, so the user presses it.

## 8. Risks, assumptions, open questions
Risks:
- **Shared code of cards and tab.** A change to `runAggregates` would silently change the cards and the SPEC-08 estimates. Mitigation: new repository, old SQL frozen, guard test.
- **Performance.** No indexes on the join columns. T6 measures, T6b is ready.
- **GitHub failures look like success** (200 with `unreachable`). Decision 7 and a test.
- **Review size.** One PR with two packages; commits per group keep it readable.

Assumptions:
- Counted runs with `agent_id` NULL are runs of deleted agents: deletion sets it to NULL, and the review service always passes an agent id (`server/src/modules/reviews/service.ts:170`).
- When only deleted agents have runs, "most active agent" shows "—".
- The findings of deleted agents take part in the overall accept rate, like their runs in the totals.
- Agents → Stats with no counted runs shows "—" and empty texts in the panels; the spec defines the special empty state for the page only.
- A rejected Sync CI also shows the app's global error toast (`client/src/lib/providers.tsx`, mutation cache); the inline alert has the text of AC-23.

Decided by the user (2026-12-24), no open question remains:
- Q1 Execution mode: multi-agent.
- Q2 Total cost difference when every run of the current period has an unknown cost: hidden (spec D5).
- Q3 Indexes: only if T6 measures more than 500 ms (T6b).
- Both recommendations accepted: the line in the "Total runs" card (spec AC-27) and the sidebar highlight (T9).

## 9. Notes for architecture & security reviewers
- New inputs: `period` (enum) and `cursor` (uuid), validated on the route. The cursor is looked up inside the agent and workspace, so an id of another workspace gives an empty page.
- Every new query filters by `workspace_id`; `:id` routes check the agent first. The API stays without auth on 127.0.0.1.
- Raw `sql` in `stats.repo.ts`: only bound parameters.
- Untrusted text (agent, skill and model names) is rendered as plain text; the only external link is `github_url`, filtered at import and again by `safeHttpUrl`.
- Layers: `domain/stats.ts` declares the row types and the repository imports them, not the other way round. `stats-service.ts` is app ring and must not import Drizzle.
- `vendor/ui` changes: one nav entry and the legend style of `Donut` (also used by `CategoryDonut`).
- No model call, no new background work.

## Implementation log
<!-- filled by implementer -->
