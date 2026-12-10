# Development Plan: Project Context reader + docs resync

- Status: DONE       <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 1
- Date: 2026-12-10
- Modules: server | client
- Spec: `specs/2026-12-10-project-context-reader.md` (SPEC-05, Status approved)
- Execution mode: multi-agent (chosen by the user 2026-12-10)

## 0. Execution mode
- Recommended: **multi-agent** — 13 tasks in 2 packages, a DB migration, a shared-contract change and
  a job-semantics change on the server, and a large client rewrite (layout, URL state, a11y tabs,
  dialog, draft guard). The groups are cleanly split by package, so each implementer loads only its
  package's skills; the client group only needs the contract (T1), not the server code.
- Multi-agent grouping:
  G1 = T1–T7 [server + shared] → G2 = T8–T13 [client] (starts after T1 is done; may run in
  parallel with T2–T7) → architecture-reviewer ‖ /code-review → fix rounds (≤ 2) → plan-verifier → /pr-self-review
- Single-agent pass: T1 → T2 → … → T13 in one implementer run (writes the tests) → /code-review
  (+ architecture-reviewer, two packages) → fix round → plan-verifier → /pr-self-review

## 1. Goal & done criteria
Replace the Project Context page's list-and-modal with a two-pane reader (left panel of documents
with an active marker and a Resync action, a reading pane with Preview / Edit tabs and a toolbar,
a footer with the file / token totals and the last clone-sync time + short SHA). Add
`POST /repos/:id/context/reindex`, which starts or joins the existing repo-intel resync job, is
throttled to one start per repo per 30 s, and record the last clone sync (time + HEAD SHA) per repo
when clone and resync jobs succeed. Edit is an unsaved in-browser draft. Done = every AC in 1a is
met and verified (AC-11 is removed in the spec).

## 1a. Traceability (AC → task → test → commit)
| AC-ID | Tasks | Test(s) that verify it | Commit |
|---|---|---|---|
| AC-1 | T10 | `ContextReader.test.tsx` — "AC-1: left panel lists every document (path, type, tokens) flat in path order next to a reading pane" | cd6bec7 |
| AC-2 | T10, T11 | `ContextReader.test.tsx` — "AC-2: click / Enter / Space on a panel item shows its full text as markdown" | cd6bec7 |
| AC-3 | T10 | `DocPanel.test.tsx` — "AC-3: the shown document's item has aria-current=true and a non-colour marker" | cd6bec7 |
| AC-4 | T10 | `ContextReader.test.tsx` — "AC-4: ?path= selects the document; without it the first is shown and written with router.replace" | cd6bec7 |
| AC-5 | T10 | `ContextReader.test.tsx` — "AC-5: unknown ?path= shows context.reader.notFound, panel stays usable" | cd6bec7 |
| AC-6 | T11 | `ReadingPane.test.tsx` — "AC-6: while the text loads a line-shaped skeleton is shown" | cd6bec7 |
| AC-7 | T11 | `ReadingPane.test.tsx` — "AC-7: 422 → context.preview.loadError, other errors → context.reader.loadFailed, Retry refetches; panel + footer stay" | cd6bec7 |
| AC-8 | T10 | `ContextReader.test.tsx` — "AC-8: filtering out the shown document keeps it in the reading pane" | cd6bec7 |
| AC-9 | T11 | `ReadingPane.test.tsx` — "AC-9: toolbar shows path, type badge, tokens and attached agents/skills or Not attached" | cd6bec7 |
| AC-10 | T11 | `ReaderTabs.test.tsx` / `ReadingPane.test.tsx` — "AC-10: Preview (default) and Edit tabs, arrow keys move between them" | cd6bec7 |
| ~~AC-11~~ | — (removed in spec rev 2) | — | — |
| AC-12 | T1, T2, T5, T8, T10 | `ReaderFooter.test.tsx` — "AC-12: footer shows N files · ≈ T tokens, then Refreshed <relative> · <sha7>, absolute time on hover and focus; refreshedUnknown when null"; `server/test/context.it.test.ts` — "AC-12: GET /repos/:id/context/sync returns last_synced_at / last_synced_sha" | 22c9df1, cd6bec7 |
| AC-13 | T1, T5 | `server/test/context.it.test.ts` — "AC-13: POST /repos/:id/context/reindex enqueues the resync job and answers 202 { job_id }"; `context-service.test.ts` — "AC-13: reindex enqueues RESYNC_JOB_KIND with { repoId }" | 22c9df1 |
| AC-14 | T8, T10 | `DocPanel.test.tsx` — "AC-14: while a resync job runs the Resync button is disabled, labelled Resyncing…, announced in a polite live region" | cd6bec7 |
| AC-15 | T8, T10 | `context.test.tsx` (hooks) — "AC-15: when the watched job turns done the list, the file texts and the sync state are invalidated"; `ContextReader.test.tsx` — "AC-15: a document added by the sync appears without a reload" | cd6bec7 |
| AC-16 | T3, T5, T8, T10 | `context.test.tsx` — "AC-16: reindex error / job failed → phase error"; `ContextReader.test.tsx` — "AC-16: role=alert context.reader.resyncError, list and selection stay"; `repo-intel-resync.test.ts` — "AC-16: the resync job handler fails the job when there is no clone or git sync fails"; `context.it.test.ts` — "AC-16: reindex on an uncloned repo → 422 repo_not_cloned" | 22c9df1, cd6bec7 |
| AC-17 | T4, T5, (T6) | `context-service.test.ts` — "AC-17: a queued/running resync job (any route) is joined: 202 with its id, no enqueue"; "AC-17: two concurrent reindex calls start one job"; `context.it.test.ts` — "AC-17: reindex while a /resync job is running returns that job id" | 22c9df1 |
| AC-18 | T11, T9 | `ReadingPane.test.tsx` — "AC-18: Edit shows a labelled textarea pre-filled with the text and the draft notice as its description" | cd6bec7 |
| AC-19 | T11 | `ReadingPane.test.tsx` — "AC-19: a changed draft renders in Preview with the Unsaved draft badge; Discard draft restores; toolbar tokens unchanged" | cd6bec7 |
| AC-20 | T12 | `ContextReader.test.tsx` / `useDraftGuard.test.tsx` — "AC-20: with a dirty draft, selecting another doc / Resync / an in-app link asks discardConfirm; Keep editing cancels, Discard proceeds; beforeunload is armed" | cd6bec7 |
| AC-21 | T11, T12 | `ReadingPane.test.tsx` — "AC-21: typing a draft sends no request carrying the draft and writes nothing to local/sessionStorage" | cd6bec7 |
| AC-22 | T2, T3 | `repo-intel-resync.test.ts` — "AC-22: a successful resync records time + HEAD sha; a failed one records nothing"; `repos-clone-sync.test.ts` — "AC-22: a successful clone job records time + currentHead"; `context.it.test.ts` — "AC-22: after the reindex job completes, GET …/context/sync shows the new sync" | 22c9df1 |
| AC-23 | T4, T5, T8, T10 | `context-domain.test.ts` — "AC-23: decideReindex → throttled with seconds left inside 30 s, join wins over throttle"; `context.it.test.ts` — "AC-23: a second reindex within 30 s after the job ended → 429 reindex_throttled { retry_after_s }"; `DocPanel.test.tsx` — "AC-23: 429 shows context.reader.resyncThrottled with seconds" | 22c9df1, cd6bec7 |
| AC-24 | T5, (T6), T8, T10 | `context.test.tsx` — "AC-24: opening with a queued/running job starts in the running phase and polls until it ends"; `context.it.test.ts` — "AC-24: GET …/context/sync reports the queued/running job" | 22c9df1, cd6bec7 |

## 2. Scope
- In scope: the AC list above; contract + migration for the last sync; the reindex and sync-state
  routes; the resync job handler failing the job on `no_clone` / `sync_failed`; the page rewrite;
  moving `useReindexContext` from `core.ts` to `context.ts` with the real response type; README
  updates for the new routes and the page.
- Out of scope (spec non-goals): Upload / new file / folder / Download; saving drafts; attaching
  from the page; any change to the agent/skill Context tabs and `DocPreviewModal` (still used by
  `ContextAttachTab`); MCP tools (mcp-server reads no context/resync route —
  spec "Verified facts", `mcp-server/src/infra/http-api.ts:36-42`); automatic resync; changing
  `POST /repos/:id/resync` (it keeps enqueueing without the join / throttle,
  `server/src/modules/repo-intel/routes.ts:43-65`).

## 3. Context read
| Source | Key constraint / fact |
|---|---|
| `specs/2026-12-10-project-context-reader.md` | AC-1 … AC-24 (AC-11 removed); rev 2 decisions; Module interaction; edge cases |
| `CLAUDE.md` | shared is copied (edit server copy, `check-shared.sh --fix`); 5 packages, no workspace; API local-only |
| `server/INSIGHTS.md:12` | fire-and-forget `jobs.enqueue` relies on `done.catch(() => {})` — any extra `.then` on `done` needs its own rejection handler |
| `server/INSIGHTS.md:20` | value imports from `repo-intel/index.ts` load routes/service; inject values from `compose.ts`, use `types.ts` |
| `server/INSIGHTS.md:27-28` | route → compose → service → repository; repository is the 2nd ctor arg; don't spread the container (lazy getters) |
| `server/INSIGHTS.md:42` | non-`AppError`s echo `e.message`; fixed-code errors must be `AppError` |
| `server/INSIGHTS.md:52` | rate-limit is off under `NODE_ENV=test` — the 429 here is our own `AppError`, not `@fastify/rate-limit` |
| `server/INSIGHTS.md:54` | `agent-check.sh server test <file>` takes package-relative paths; check "N passed" > 0 |
| `server/INSIGHTS.md:59` | body-less POST: don't declare a body schema (null body → 422) |
| `server/INSIGHTS.md:62` | module-level in-flight maps leak between apps in one test file → keep reindex state per service instance |
| `server/INSIGHTS.md:63` | only `git.sync` (resync) moves the clone; refresh only fetches |
| `client/INSIGHTS.md:13` | `role="status"` must stay mounted, change its text |
| `client/INSIGHTS.md:16` | no Tooltip/Popover in `@devdigest/ui`; hover/focus popovers are hand-rolled |
| `client/INSIGHTS.md:18-19` | query keys only in `lib/hooks/keys.ts`; UI imports `ApiError` from `@/lib/api-error` |
| `client/INSIGHTS.md:36` | use `userEvent.setup()` |
| `client/INSIGHTS.md:37` | `Markdown` needs the `.skill-prose` wrapper for headings/lists |
| `client/INSIGHTS.md:42` | page tests mocking `next/navigation`: `useSearchParams` via `useSyncExternalStore` that `replace` updates (`pr-brief-navigation.test.tsx:17-47`) |
| `client/INSIGHTS.md:52` | client may only `import type` from `@devdigest/shared` |
| `server/src/modules/context/routes.ts:19-58` | existing 4 routes; `getContext` for workspace; service built once per app via `createContextService` |
| `server/src/modules/context/compose.ts:7,10-29` | module-level `tokenCache`; explicit getters for lazy deps |
| `server/src/modules/context/service.ts:62-91,225-232,242-262` | `list`, `file`, `requireRepo` (404 / 422 `repo_not_cloned`), `listDocs` walk + path sort |
| `server/src/modules/context/repository.ts:41-47` | `findRepo` workspace-scoped |
| `server/src/modules/repo-intel/routes.ts:43-65` | `/resync` enqueues `RESYNC_JOB_KIND` `{ repoId }`, no dedupe |
| `server/src/modules/repo-intel/service.ts:149-174,184-194` | `resyncRepo` never throws (degraded `no_clone` / `sync_failed:*`), so the job always ends `done` today; handler registration |
| `server/src/modules/repo-intel/types.ts:195` | public re-export of `INDEX_JOB_KIND`, `REFRESH_JOB_KIND` only |
| `server/src/modules/repo-intel/repository.ts:138-150` | `getRepoBasics` reads `repos` |
| `server/src/modules/repos/service.ts:50-83` | clone job: `git.clone` → `updateClonePath` → enqueue index |
| `server/src/modules/repos/repository.ts:73-78` | `updateClonePath` sets `clonePath`, `lastPolledAt` |
| `server/src/platform/jobs.ts:56-91` | `enqueue` → `{ id, done }`; `withRetry` without `isRetryable` retries only transient errors (`platform/resilience.ts:40-49`); timeout 120 s |
| `server/src/db/schema/ops.ts:6-27` | `jobs`: workspace_id, kind, payload jsonb, status queued/running/done/failed, scheduled_at, finished_at |
| `server/src/db/schema/repos.ts:5-25` | `repos` has no last-sync columns |
| `server/src/app.ts:70-86,166-171` | boot reaper pattern for runs (awaited before listen); AppError → `{ error: { code, message, details } }` |
| `server/src/adapters/mocks.ts:335-343` | `MockGitClient.sync` / `currentHead` |
| `server/src/vendor/shared/adapters.ts:237-264` | `GitClient.sync` returns `{ head }`; `currentHead` |
| `server/src/vendor/shared/contracts/platform.ts:273-283,313-319` | `SpecFile`; pre-declared `IndexStatus` (only used by the dead hook) |
| `server/test/context.it.test.ts:21-82`, `server/test/repo-intel-resync.test.ts:30-50`, `server/test/context-service.test.ts:1-30` | test harnesses to extend |
| `client/src/app/repos/[repoId]/context/page.tsx:13-23` | page = AppShell + `ContextCatalog` |
| `client/src/app/repos/[repoId]/context/_components/ContextCatalog/ContextCatalog.tsx:11-98` | current list, filter, footer, modal |
| `client/src/components/project-context/DocPreviewModal/DocPreviewModal.tsx:28-54` | focus-trap + Esc + return-focus pattern to copy for the discard dialog |
| `client/src/lib/hooks/context.ts:10-27`, `keys.ts:14-18` | `useContextFiles`, `useContextFile` (no staleTime), keys |
| `client/src/lib/hooks/core.ts:140-146`, `hooks/index.ts:4` | dead `useReindexContext` typed `IndexStatus`, re-exported by the barrel |
| `client/src/lib/hooks/blast.ts:40-78`, `client/messages/en/blast.json:32-33` | Blast resync polls index-state; "Resync" / "Resyncing…" wording |
| `client/src/vendor/ui/kit/Tabs.tsx:5-55` | kit `Tabs` has no `role="tab"` / arrow keys → not enough for the spec's a11y line |
| `client/src/lib/api-error.ts:5-16` | `ApiError.status/code/details` |
| `client/messages/en/context.json` | existing keys (`footer`, `preview.loadError`, `empty.*`, `notAttached`) |
| `ConventionsView.tsx:4,35` | `useFormatter` from next-intl already used (relative / absolute time) |
| `.claude/skills/onion-architecture/SKILL.md` (preloaded) | rings; routes → service only; ORM only in repositories; pure rules in `domain.ts` |
| `.claude/skills/frontend-architecture/SKILL.md` (preloaded) | colocate in `_components/<Name>/`; data via `lib/hooks/<domain>.ts`; keys once; no `export *` |
| `.claude/skills/fastify-best-practices/SKILL.md`, `rules/error-handling.md` | schema-first routes; errors via the app's error handler (`AppError` here) |
| `.claude/skills/drizzle-orm-patterns/SKILL.md` | typed queries, `.returning()`; migrations via generate |
| `.claude/skills/postgresql-table-design/SKILL.md` | `timestamptz`, `text`, nullable where semantically optional |
| `.claude/skills/zod/SKILL.md` | `z.infer`, enums for fixed values, `nullable` vs `optional` |
| `.claude/skills/security/SKILL.md` | A01/A05/A10: scope by workspace, no raw HTML, fail closed, generic error text |
| `.claude/skills/react-best-practices/SKILL.md` | derive don't store; effects only for external systems; URL state in search params; focus trap in modals |
| `.claude/skills/next-best-practices/SKILL.md` | `useSearchParams` / `useRouter` navigation hooks; Suspense / CSR bailout note |
| `.claude/skills/react-testing-library/SKILL.md` | role queries first, `userEvent`, `findBy` for async |
| `.claude/skills/typescript-expert/SKILL.md` | strict typing; no `any` |
| `.claude/skills/ux-states-a11y/SKILL.md` (preloaded) | state matrix, live regions, focus rules, WCAG quick list |
| `.claude/skills/sdd-spec/review-checklist.md` A | gate passed (no NC, AC-IDs present, approved) |

## 4. Affected modules & contracts
- Shared schemas (`server/src/vendor/shared/contracts/platform.ts`, Project Context section; mirrored by `check-shared.sh --fix`):
  ```ts
  export const ContextSyncJobStatus = z.enum(['queued', 'running', 'done', 'failed']);
  export const ContextSyncJob = z.object({
    id: z.string().uuid(),
    status: ContextSyncJobStatus,
    finished_at: z.string().nullable(),
  });
  export const ContextSyncState = z.object({
    last_synced_at: z.string().nullable(),   // ISO; null = never recorded (refreshedUnknown)
    last_synced_sha: z.string().nullable(),
    job: ContextSyncJob.nullable(),           // newest resync job of the repo (any route), or null
  });
  export const ContextReindexResponse = z.object({
    job_id: z.string().uuid(),
    joined: z.boolean(),                      // true = an already queued/running job was returned
  });
  ```
  `IndexStatus` stays (pre-declared roadmap contract), but no client code uses it any more.
- API routes (`server/src/modules/context/routes.ts`):
  - `POST /repos/:id/context/reindex` — no body → `202 ContextReindexResponse`;
    `404 not_found`, `422 repo_not_cloned`, `429 reindex_throttled` (`details: { retry_after_s: number }`,
    plus a `Retry-After` header), `503 reindex_unavailable` (enqueue failed).
  - `GET /repos/:id/context/sync` → `200 ContextSyncState`; `404` for an unknown repo (works for an
    uncloned repo: all nulls).
- DB tables: `repos` + `last_synced_at timestamptz NULL`, `last_synced_sha text NULL` (migration 0020,
  generated). `jobs` is read only (no schema change).
- Job semantics: the `RESYNC_JOB_KIND` handler throws when `resyncRepo` returns `no_clone` or
  `sync_failed:*` → the job row becomes `failed` (Blast Radius is unaffected: it polls
  `index-state`, `client/src/lib/hooks/blast.ts:39-75`).
- Client: page `/repos/[repoId]/context` (new `ContextReader` tree replaces `ContextCatalog`);
  hooks in `lib/hooks/context.ts`; key `contextSync` in `keys.ts`; `messages/en/context.json` `reader.*`.
- mcp-server: not affected (no route it reads changes).

## 5. Tasks

### T1 [server] Shared contracts: sync state + reindex response
- Files: `server/src/vendor/shared/contracts/platform.ts` (edit); `client/src/vendor/shared/**` (synced by `./scripts/check-shared.sh --fix`, never hand-edited)
- Change: add `ContextSyncJobStatus`, `ContextSyncJob`, `ContextSyncState`, `ContextReindexResponse`
  (+ `z.infer` types) to the Project Context section, shapes as in section 4. Grep
  `vendor/shared/contracts/` first for name clashes (server/INSIGHTS.md:31).
- AC: enabler for AC-12, AC-13, AC-17, AC-24
- Skills: zod, typescript-expert
- Depends on: —
- Acceptance: both copies identical; types export from `@devdigest/shared`.
- Tests by: implementer (no behaviour; covered by T5 route tests)
- Verify: `./scripts/agent-check.sh shared` · `./scripts/agent-check.sh server typecheck`

### T2 [server] DB: last sync columns on `repos`  (MIGRATION — planned)
- Files: `server/src/db/schema/repos.ts` (edit); `server/src/db/migrations/0020_*.sql` + `meta/` (new, via `pnpm db:generate` in `server/`)
- Change: add `lastSyncedAt: timestamp('last_synced_at', { withTimezone: true })` and
  `lastSyncedSha: text('last_synced_sha')`, both nullable (null = repo cloned before this feature,
  spec edge case). No backfill. Do not edit existing migrations.
- AC: AC-22 (enabler of AC-12)
- Skills: drizzle-orm-patterns, postgresql-table-design, onion-architecture, typescript-expert, security
- Depends on: —
- Acceptance: generated SQL is exactly two `ALTER TABLE "repos" ADD COLUMN` statements.
- Tests by: implementer (covered by T3/T5 tests)
- Verify: `./scripts/agent-check.sh server typecheck`

### T3 [server] Record the last sync; fail the resync job on sync failure
- Files: `server/src/modules/repos/repository.ts` (edit), `server/src/modules/repos/service.ts` (edit),
  `server/src/modules/repo-intel/repository.ts` (edit), `server/src/modules/repo-intel/service.ts` (edit),
  `server/src/modules/repo-intel/types.ts` (edit), `server/test/repo-intel-resync.test.ts` (edit),
  `server/test/repos-clone-sync.test.ts` (new)
- Change:
  - repos: after a successful `git.clone`, read `git.currentHead(ref)` and store `lastSyncedAt = now`,
    `lastSyncedSha = head` together with the clone path (`updateClonePath(repoId, path, head)`). If
    `currentHead` throws, keep the clone result, skip the sync record, keep the job successful.
  - repo-intel: `RepoIntelRepository.recordSync(repoId, sha, at)` (update `repos`); `resyncRepo`
    records after `git.sync` succeeded AND the index pass returned (so only a successful job records,
    AC-22), using `head` from `git.sync`.
  - The `RESYNC_JOB_KIND` handler throws an `Error` with a fixed message (`resync_no_clone` /
    `resync_sync_failed`, no raw git text) when the result reason is `no_clone` or starts with
    `sync_failed`, so the job becomes `failed` (AC-16). `resyncRepo` itself keeps returning a
    degraded result (its existing tests stay valid).
  - Export `RESYNC_JOB_KIND` from `repo-intel/types.ts` (public surface, next to `INDEX_JOB_KIND`).
- AC: AC-22, AC-16
- Skills: onion-architecture, drizzle-orm-patterns, typescript-expert, security
- Depends on: T2
- Acceptance: successful clone / resync → both columns set; failed sync / no clone → no write, job `failed`.
- Tests by: implementer (AC-22, AC-16 + handler-throws wiring)
- Verify: `./scripts/agent-check.sh server test related server/src/modules/repo-intel/service.ts server/src/modules/repos/service.ts`

### T4 [server] Context domain rule + repository reads for jobs and last sync
- Files: `server/src/modules/context/domain.ts` (edit), `server/src/modules/context/constants.ts` (edit),
  `server/src/modules/context/repository.ts` (edit), `server/test/context-domain.test.ts` (edit)
- Change:
  - constant `REINDEX_THROTTLE_MS = 30_000`.
  - pure `decideReindex({ activeJobId, lastStartMs, nowMs, windowMs })` →
    `{ kind: 'join', jobId } | { kind: 'throttled', retryAfterS } | { kind: 'start' }`; join wins over
    throttle (AC-17 before AC-23, spec sequence diagram); `retryAfterS = ceil(remaining / 1000)`, ≥ 1.
  - repository: `activeJob(workspaceId, repoId, kind)` (newest `queued|running` job with
    `payload->>'repoId' = repoId`), `latestJob(workspaceId, repoId, kind)` (newest by `scheduled_at`,
    any status), `lastSync(workspaceId, repoId)` → `{ at, sha } | undefined`. Workspace-scoped; map
    rows to plain objects (no `$inferSelect` across the boundary).
- AC: AC-17, AC-23 (enabler of AC-24, AC-12)
- Skills: onion-architecture, drizzle-orm-patterns, typescript-expert, security
- Depends on: T2
- Acceptance: domain function has unit tests for join / throttled / start and the 30 s boundary.
- Tests by: implementer (AC-23 domain cases, AC-17 join precedence)
- Verify: `./scripts/agent-check.sh server test related server/src/modules/context/domain.ts`

### T5 [server] Reindex + sync-state routes and service
- Files: `server/src/modules/context/service.ts` (edit), `server/src/modules/context/compose.ts` (edit),
  `server/src/modules/context/routes.ts` (edit), `server/test/context-service.test.ts` (edit),
  `server/test/context.it.test.ts` (edit)
- Change:
  - `ContextDeps` gains `enqueueResync(workspaceId, repoId) → Promise<{ id; done }>`,
    `resyncJobKind`, `now()`, and per-instance reindex state `{ starts: Map<repoId, ms>, pending:
    Map<repoId, Promise<…>> }`. `compose.ts` builds them fresh per `createContextService` call (routes
    call it once per app → no cross-app leak, server/INSIGHTS.md:62); `RESYNC_JOB_KIND` imported from
    `../repo-intel/types.js`; `jobs.enqueue` passed as a closure.
  - `service.reindex(ws, repoId)`: `requireRepo` (404 / 422 `repo_not_cloned`) → if a `pending`
    promise exists for the repo, await it and return `joined: true` (concurrent calls start one job) →
    else `activeJob` → `decideReindex` → join (202, `joined: true`) / throttled (`AppError
    ('reindex_throttled', …, 429, { retry_after_s })`) / start: record `starts`, enqueue; enqueue
    failure → `AppError('reindex_unavailable', …, 503)`.
  - Observability: one `log.info` per request `{ repoId, outcome: started|joined|throttled|error, jobId }`;
    for `started`, attach `done.then(log duration ms + doc count before/after).catch(log warn)`
    (counts = clone walk filtered by `isContextDoc`, no token reads). Every chain has a rejection
    handler (server/INSIGHTS.md:12).
  - `service.syncState(ws, repoId)`: repo must exist (404), no clone needed → `ContextSyncState`
    from `lastSync` + `latestJob` (ISO strings).
  - Routes: `POST /repos/:id/context/reindex` (params only, no body schema; `reply.code(202)`;
    response `{ 202: ContextReindexResponse }`; on 429 set `Retry-After`), `GET /repos/:id/context/sync`
    (`{ 200: ContextSyncState }`). Update the route header comment.
- AC: AC-13, AC-16, AC-17, AC-23, AC-24 (server side), AC-12 (server side), AC-22 (it-test)
- Skills: onion-architecture, fastify-best-practices → `rules/error-handling.md`, zod, typescript-expert, security
- Depends on: T1, T3, T4
- Acceptance: it-tests with `MockGitClient` override show 202 + job id, join of a `/resync` job,
  429 after a finished job inside 30 s, 422 on an uncloned repo, sync state before/after the job.
- Tests by: implementer (AC-12, AC-13, AC-16, AC-17, AC-22, AC-23, AC-24 + concurrency join)
- Verify: `./scripts/agent-check.sh server test related server/src/modules/context/service.ts` ·
  `./scripts/agent-check.sh server test test/context.it.test.ts` (Docker; check "N passed" > 0)

### T6 [server] Fail orphaned jobs on boot (Q1 = A, in scope)
- Files: `server/src/platform/jobs.ts` (edit: `JobStore.failOrphaned()`), `server/src/db/job-store.ts`
  (edit), `server/src/app.ts` (edit: await next to the runs reaper, `app.ts:70-86`), `server/test/jobs-runner.test.ts` (edit)
- Change: on boot mark every `queued|running` job `failed` with error `orphaned_on_boot` before the
  server accepts requests (single instance per DB, same assumption as the runs reaper). Without it, a
  job row left `running` by a dead process would be joined forever (AC-17) and keep the page in
  "Resyncing…" forever (AC-24).
- AC: enabler of AC-17, AC-24
- Skills: onion-architecture, fastify-best-practices, drizzle-orm-patterns, typescript-expert, security
- Depends on: —
- Acceptance: a store with orphaned rows → all `failed` after boot; non-fatal on DB error (warn log).
- Tests by: implementer (unit on `JobRunner`/store fake)
- Verify: `./scripts/agent-check.sh server test related server/src/platform/jobs.ts`

### T7 [server] Docs: API map + context module README
- Files: `server/README.md` (edit: "Project context routes" table `:154-171`, module diagram `:86`),
  `server/src/modules/context/README.md` (edit)
- Change: document the two routes, the join / throttle rules, last-sync recording and the resync
  job's `failed` semantics.
- AC: — (docs for AC-13, AC-22)
- Skills: mermaid-diagram (only if the diagram line changes)
- Depends on: T5
- Acceptance: routes table matches the shipped schemas.
- Tests by: —
- Verify: `./scripts/agent-check.sh server`

### T8 [client] Hooks: sync state, reindex, resync orchestration
- Files: `client/src/lib/hooks/keys.ts` (edit: `contextSync(repoId)`, `contextFilesAll(repoId)` prefix
  `["context-file", repoId]`), `client/src/lib/hooks/keys.test.ts` (edit), `client/src/lib/hooks/context.ts`
  (edit), `client/src/lib/hooks/core.ts` (edit: remove `useReindexContext`), `client/src/lib/hooks/index.ts`
  (edit: drop it from the barrel line), `client/src/lib/hooks/context.test.tsx` (edit)
- Change:
  - `useContextSyncState(repoId)` → `GET /repos/:id/context/sync`, `refetchInterval` ≈ 2 s while
    `job.status` is `queued|running`, otherwise off.
  - `useReindexContext(repoId)` → `POST …/context/reindex` typed `ContextReindexResponse`.
  - `useContextResync(repoId)` → `{ phase: 'idle'|'running'|'error'|'throttled', retryAfterS,
    start(), lastSync }`. Running = a started/joined job id is watched OR the polled `job` is
    queued/running (AC-24, also catches jobs started elsewhere). When the watched/polled job turns
    `done` → invalidate `context(repoId)`, `contextFilesAll(repoId)`, `contextAttachmentsAll(repoId)`,
    `contextSync(repoId)` (AC-15); `failed` or a request error → `error` (AC-16); `ApiError` 429
    `reindex_throttled` → `throttled` with `details.retry_after_s` (AC-23).
  - `useContextFile`: `staleTime: Infinity` (switching back shows cached text with no request; the
    resync invalidation above refreshes it — spec Non-functional "Performance").
- AC: AC-13, AC-14, AC-15, AC-16, AC-23, AC-24, AC-12 (data)
- Skills: frontend-architecture, react-best-practices, security; tests: react-testing-library
- Depends on: T1
- Acceptance: no component calls `api`; keys only in `keys.ts`; `import type` only from shared.
- Tests by: implementer (AC-15, AC-16, AC-23, AC-24 hook cases)
- Verify: `./scripts/agent-check.sh client test related client/src/lib/hooks/context.ts client/src/lib/hooks/keys.ts`

### T9 [client] Messages: `context.reader.*`
- Files: `client/messages/en/context.json` (edit)
- Change: add `reader.*` with the spec's exact texts: `notFound`, `loadFailed`, `resync` ("Resync"),
  `resyncing` ("Resyncing…"), `resyncError`, `resyncThrottled` ("Synced moments ago. Try again in
  {seconds} s."), `draftNotice`, `unsavedDraft`, `discardDraft` ("Discard draft"), `discardConfirm`,
  `discard` ("Discard"), `keepEditing` ("Keep editing"), `refreshed` ("Refreshed {when} · {sha}"),
  `refreshedUnknown`, `tabPreview`, `tabEdit`, `editLabel`, `panelLabel`, `retry`, `attachedTo`.
  Remove `preview.button` / `preview.buttonFor` only if no consumer remains (grep first; the modal's
  keys stay).
- AC: enabler for AC-5, AC-7, AC-12, AC-14, AC-16, AC-18 … AC-20, AC-23
- Skills: —
- Depends on: —
- Acceptance: every user-visible string of T10–T12 comes from this file.
- Tests by: — (asserted through T10–T12 tests)
- Verify: `./scripts/agent-check.sh client typecheck`

### T10 [client] Reader layout: panel, selection in URL, footer, resync UI
- Files (all under `client/src/app/repos/[repoId]/context/`): `page.tsx` (edit), `_components/ContextReader/`
  (new: `ContextReader.tsx`, `index.ts`, `styles.ts`, `helpers.ts` + `helpers.test.ts`, `useSelectedPath.ts`,
  `ContextReader.test.tsx`), `_components/ContextReader/_components/DocPanel/` (new, + test),
  `_components/ContextReader/_components/ReaderFooter/` (new, + test), `_components/ContextCatalog/` (delete,
  its SPEC-01 tests — AC-3 list, AC-5 error, empty state, AC-22 footer — are moved into the new tests)
- Change:
  - `ContextReader` owns: `useContextFiles`, `useContextResync`, filter state, draft state (from T12),
    `useSelectedPath` (reads `?path=`; if missing and the list is loaded, `router.replace` to the first
    path; selecting also uses `router.replace` — no history entries, so Back never bypasses the draft
    guard). One `h1` (page heading kept). Empty list → SPEC-01 empty state + header Resync stays (spec
    edge case); error → SPEC-01 error state.
  - `DocPanel`: header with filter input and Resync `Button` (`disabled` + `context.reader.resyncing`
    while running, AC-14), an always-mounted `role="status" aria-live="polite"` region (client/INSIGHTS.md:13),
    `role="alert"` for `resyncError` / `resyncThrottled` (AC-16, AC-23); list of `<button>` items
    (path truncated from the start by pure `truncateStart` in `helpers.ts`, full path as accessible
    name + `title`, `DocTypeBadge`, token count), active item `aria-current="true"` + a non-colour
    marker (left bar + bold / icon) (AC-1, AC-3); panel scrolls on its own; filter never clears the
    selection (AC-8).
  - Reading pane slot: `ReadingPane` (T11) for a listed path; `context.reader.notFound` for an
    unlisted `?path=` (AC-5).
  - `ReaderFooter`: SPEC-01 `context.footer` + `RefreshedCaption`: `useFormatter().relativeTime` /
    `dateTime`, sha sliced to 7; focusable (`tabIndex=0`) with the absolute time shown on hover AND
    focus (hand-rolled, client/INSIGHTS.md:16) and in `title`; `refreshedUnknown` when null (AC-12).
  - Layout: flex-wrap (panel `flex: 1 1 260px`, pane `flex: 3 1 420px`) so it stacks at 320 px with no
    media query; targets ≥ 24×24 px.
- AC: AC-1, AC-2, AC-3, AC-4, AC-5, AC-8, AC-12, AC-14, AC-15, AC-16, AC-23, AC-24
- Skills: frontend-architecture → `references/nextjs-architecture.md`, react-best-practices,
  next-best-practices, security, ux-states-a11y; tests: react-testing-library
- Depends on: T8, T9
- Acceptance: page imports no `DocPreviewModal`; route-local components only; page test mocks
  `next/navigation` per client/INSIGHTS.md:42.
- Tests by: implementer (AC-1 … AC-5, AC-8, AC-12, AC-14 … AC-16, AC-23, AC-24 + `truncateStart`)
- Verify: `./scripts/agent-check.sh client test related "client/src/app/repos/[repoId]/context/page.tsx"` (if the
  `[...]` path matches nothing, filter by name: `ContextReader`, client/INSIGHTS.md:32)

### T11 [client] Reading pane: toolbar, accessible tabs, preview, draft editor
- Files: `_components/ContextReader/_components/ReadingPane/` (new: `ReadingPane.tsx`, `index.ts`, `styles.ts`,
  `ReadingPane.test.tsx`, `_components/ReaderTabs/` (+ test), `_components/PaneToolbar/`, `_components/DraftEditor/`)
- Change:
  - `PaneToolbar`: full path (wrapped), `DocTypeBadge`, document token count (from the list entry,
    never the draft — AC-19), attached agents / skills badges or `context.notAttached` (AC-9).
  - `ReaderTabs`: local `role="tablist"`/`tab`/`tabpanel`, `aria-selected`, roving `tabIndex`,
    ArrowLeft/Right/Home/End (kit `Tabs` lacks these, `vendor/ui/kit/Tabs.tsx:25-49`; don't fork the kit).
    Preview default (AC-10).
  - Preview: `useContextFile`; loading → 3–5 `Skeleton` lines (AC-6); error → `ApiError.status === 422`
    → `context.preview.loadError`, else `context.reader.loadFailed`, with a Retry button (`refetch`)
    (AC-7); content → `Markdown` inside `.skill-prose` (AC-2). With a draft that differs from the
    text: render the draft, `Badge` "Unsaved draft" + "Discard draft" button (AC-19).
  - `DraftEditor`: native `<textarea>` with a visible `<label htmlFor>` and `aria-describedby` = the
    draft notice (AC-18); pre-filled with the document text; draft lives only in React state lifted to
    `ContextReader` (no storage, no request — AC-21). Edit tab disabled when the file load failed
    (spec edge case "Unreadable document").
- AC: AC-2, AC-6, AC-7, AC-9, AC-10, AC-18, AC-19, AC-21
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, ux-states-a11y;
  tests: react-testing-library
- Depends on: T8, T9
- Acceptance: draft text never reaches `api.*` / `fetch` / `localStorage` / `sessionStorage` (spied in
  the AC-21 test); untrusted text only through `Markdown` (no `dangerouslySetInnerHTML`).
- Tests by: implementer (AC-2, AC-6, AC-7, AC-9, AC-10, AC-18, AC-19, AC-21)
- Verify: `./scripts/agent-check.sh client test related <ReadingPane files>` (or by name `ReadingPane`)

### T12 [client] Draft guard: discard confirm, link interception, leave-page prompt
- Files: `_components/ContextReader/useDraftGuard.ts` (new, + `useDraftGuard.test.tsx`),
  `_components/ContextReader/_components/DiscardConfirm/` (new, + test), `ContextReader.tsx` (edit)
- Change:
  - `DiscardConfirm`: `Modal` with `context.reader.discardConfirm`, buttons "Discard" / "Keep editing";
    focus moves in, Tab is trapped, Esc = Keep editing, focus returns to the triggering control (copy
    the pattern of `DocPreviewModal.tsx:28-54`; second consumer → keep a local copy, no promotion yet).
  - `useDraftGuard(dirty)`: `guard(action)` runs `action` directly when clean, else opens the confirm
    and runs it only after Discard (used for panel selection, Resync start, AC-20). While dirty:
    a `beforeunload` listener (reload / close) and a capture-phase `click` listener on `document` for
    same-origin `a[href]` that leave the current URL (in-app links: sidebar, crumbs) → preventDefault,
    confirm, then `router.push(href)`. Listeners are removed when clean / on unmount.
- AC: AC-20, AC-21
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, ux-states-a11y;
  tests: react-testing-library
- Depends on: T10, T11
- Acceptance: with a clean draft no dialog and no listeners; with a dirty one each of the three
  triggers asks first.
- Tests by: implementer (AC-20 for select / resync / link / beforeunload, Esc + focus return)
- Verify: `./scripts/agent-check.sh client test related <useDraftGuard + DiscardConfirm files>` ·
  `./scripts/agent-check.sh client`

### T13 [client] Docs: client README page section
- Files: `client/README.md` (edit `:33-56`)
- Change: describe the reader, the hooks and the reindex / sync routes; link SPEC-05.
- AC: —
- Skills: mermaid-diagram (only if the route diagram changes)
- Depends on: T10–T12
- Tests by: —
- Verify: `./scripts/agent-check.sh client`

## 6. Order & dependencies
T1 → T2 → (T3, T4) → T5 → T7 · T6 independent (only if Q1 = A)
T1 → T8; T9 independent → T10 → T11 → T12 → T13
(G2 may start once T1 is merged in the working tree.)

## 7. Test plan
- Tests per AC (from the spec, written by the implementer before the code of its task): see 1a.
  Test names start with the AC-ID.
- Server unit: `server/test/context-domain.test.ts`, `context-service.test.ts`, `repo-intel-resync.test.ts`,
  `repos-clone-sync.test.ts` (new), `jobs-runner.test.ts` (T6 only).
- Server integration (Docker, only these files): `./scripts/agent-check.sh server test test/context.it.test.ts`
  — build the app with `overrides.git = new MockGitClient({ syncedHead })` and await the job
  (`jobs.onIdle()` or poll `GET …/context/sync`). Throttle test uses a finished job (no running job).
- Client: `ContextReader.test.tsx`, `DocPanel.test.tsx`, `ReaderFooter.test.tsx`, `ReadingPane.test.tsx`,
  `ReaderTabs.test.tsx`, `DiscardConfirm.test.tsx`, `useDraftGuard.test.tsx`, `helpers.test.ts`,
  `lib/hooks/context.test.tsx`, `keys.test.ts`. Hooks mocked per domain file; `next/navigation` mocked
  with the `useSyncExternalStore` store.
- Final checks per touched package: `./scripts/agent-check.sh server` · `./scripts/agent-check.sh client`
  · `./scripts/agent-check.sh shared`.
- e2e: none.

## 8. Risks, assumptions, open questions
- Assumption: the "previous reindex start" for AC-23 is held in memory per app instance (lost on
  restart — then the first reindex is never throttled). Acceptable for a local single-process API.
- Assumption: `GET /repos/:id/context/sync` is a new route instead of changing `GET /repos/:id/context`
  (the spec's diagram shows "relist + last sync" there). See Q2.
- Risk: the clone job on an existing clone only fetches (`simple-git.ts:182-189`), yet AC-22 records it
  as a sync; `currentHead` then reports the unmoved checkout's SHA, so the caption stays truthful
  about the files on disk.
- Risk: making the resync job `failed` on a sync failure changes the `jobs` row outcome for Blast
  Radius' Resync too; its UI reads `index-state`, not the job, so it behaves the same. A plain Error is
  not retried (`resilience.ts:40-49`), network-coded git errors may be retried up to 2 times.
- Risk: the in-app-link guard intercepts `<a>` clicks only; browser Back/Forward (popstate) is not
  covered by AC-20 and is not guarded (selections use `replace`, so Back leaves the page).
- Risk: `index.ts` barrel `useReindexContext` re-export removal — grep shows no consumer
  (`client/src/lib/hooks/index.ts:4`).
- Risk (T6): the boot reaper also fails orphaned clone/index jobs — correct (no runner survives a
  restart), same single-instance assumption as the runs reaper (`app.ts:80`).
- Open questions for the user:
  - Q1 (orphaned jobs): A — fail every queued/running job on boot (T6, mirrors the runs reaper) ·
    B — ignore jobs older than ~10 min in the join / in-progress lookup (no platform change) ·
    C — nothing. Recommended A.
  - Q2 (where the last sync is read): A — new `GET /repos/:id/context/sync` (sync state + newest job,
    also used for polling and AC-24) · B — change `GET /repos/:id/context` to `{ files, last_sync }`
    (breaking for `useContextFiles` consumers incl. the Context tabs) · C — add fields to the `Repo` DTO
    (wider contract, polled separately). Recommended A.
- Recommendations not yet accepted: none beyond Q1/Q2.
- User decisions (2026-12-10): Q1 = A (fail orphaned queued/running jobs on boot, T6 in scope); Q2 = A (new `GET /repos/:id/context/sync`); execution mode = multi-agent (G1 = T1–T7, G2 = T8–T13).

## 9. Notes for architecture & security reviewers
- New endpoints: `POST /repos/:id/context/reindex`, `GET /repos/:id/context/sync` — unauthenticated by
  design, local-only; both workspace-scoped via `getContext` + `findRepo`; the jobs lookup filters by
  `workspace_id` and `payload->>'repoId'`.
- Abuse bound: ≤ 1 start / repo / 30 s + join; the global 120/min limit still applies.
- Error text: `jobs.error` may hold git output; the sync-state response returns only `status` and
  `finished_at`, never the error text. Handler errors use fixed messages.
- Layering: context compose imports `RESYNC_JOB_KIND` from `repo-intel/types.ts` (public surface),
  never `repo-intel/index.ts` (server/INSIGHTS.md:20); `jobs` table read only in `context/repository.ts`.
- Two modules write the new `repos` columns (repos clone job, repo-intel resync) — each through its
  own repository.
- Untrusted text: document text, paths and the draft render only via `Markdown` / text nodes; `?path=`
  is used only as a lookup key into the listing (no request for an unlisted path), the server
  re-validates it (`service.ts:82-85`). The draft never leaves React state.
- Fire-and-forget: the `done.then(...)` observability chain must end in `.catch`.

## Run state
- Commit policy: per group and fix round
- Base: 768fdbc5972a0f8361489bae9399509ded3b3b8c
- Phase: done
- Verify: plan-verifier 23/23 AC met at c583e01; spec stays approved (user)
- Round 4 start: c583e01
- Round 3 start: 6a15a12
- Round 2 start: d62d3aa
- Round 1 start: cd6bec7
- Round: 3 (max 3, extended by user)
- Groups: G1 ✅ 22c9df1 · G2 ✅ cd6bec7

## Implementation log
<!-- filled by implementer -->
- T1 ✅ 2026-12-10 — files: server/src/vendor/shared/contracts/platform.ts (+ client copy via check-shared --fix); verify: agent-check shared + server typecheck → pass
- T2 ✅ 2026-12-10 — files: server/src/db/schema/repos.ts, server/src/db/migrations/0020_tired_pandemic.sql (+ meta); two ADD COLUMN statements; verify: server typecheck → pass
- T3 ✅ 2026-12-10 — files: repos/{repository,service}.ts, repo-intel/{repository,service,types}.ts, test/repo-intel-resync.test.ts, test/repos-clone-sync.test.ts (new), test/repo-intel-resync-full.test.ts (stub gained recordSync); verify: test related → 8 + 3 passed
- T4 ✅ 2026-12-10 — files: context/{domain,constants,repository}.ts, test/context-domain.test.ts; verify: test → 12 passed
- T5 ✅ 2026-12-10 — files: context/{service,compose,routes,index}.ts, test/context-service.test.ts, test/context.it.test.ts; verify: unit 11 passed; context.it 26 passed (Docker)
- T6 ✅ 2026-12-10 — files: platform/jobs.ts, db/job-store.ts, app.ts, test/jobs-runner.test.ts; verify: test → 4 passed
- T7 ✅ 2026-12-10 — files: server/README.md, context/README.md; verify: agent-check server → typecheck, 467 passed, arch
- T8 ✅ 2026-12-10 — files: client/src/lib/hooks/{keys,keys.test,context,context.test,core,index}.ts(x), lib/types.ts (re-export ContextSyncState/ContextSyncJob/ContextReindexResponse); verify: test context.test.tsx → 8 passed, keys.test → 4 passed
- T9 ✅ 2026-12-10 — files: client/messages/en/context.json (`reader.*`; no `retry` key: ErrorState carries its own Retry; `preview.button*` kept, AttachRow uses them); verify: client typecheck → pass
- T10 ✅ 2026-12-10 — files: context/page.tsx, _components/ContextReader/{ContextReader.tsx,index.ts,styles.ts,constants.ts,helpers.ts,useSelectedPath.ts, tests}, _components/{DocPanel,ReaderFooter,ResyncControl}/, ContextCatalog deleted; verify: test ContextReader/DocPanel/ReaderFooter/helpers → 41 passed
- T11 ✅ 2026-12-10 — files: ContextReader/_components/ReadingPane/{ReadingPane,styles,constants,index}, _components/{ReaderTabs,PaneToolbar,DraftEditor}/ + tests; verify: test ReadingPane → 9 passed
- T12 ✅ 2026-12-10 — files: ContextReader/useDraftGuard.ts(+test), _components/DiscardConfirm/(+test), ContextReader.tsx; verify: test useDraftGuard/DiscardConfirm → passed; agent-check client → typecheck, lint, 335 passed, arch
- T13 ✅ 2026-12-10 — files: client/README.md (Project Context section + route diagram); verify: agent-check client → green

## Review round 1
Sources: architecture-reviewer (0 findings, arch:check clean server + client) · /code-review medium (branch vs main — also covers the SPEC-04 PR Brief commits already on this branch).
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R1-1 | /code-review | minor | server/src/modules/repo-intel/service.ts:196 | new (behaviour) | resync job now fails on any git sync error; POST /repos/:id/resync does not join an active job, so two concurrent resyncs can collide on .git/index.lock and the Context page shows a resync error | fix (user) | closed (F1, d62d3aa) |
| R1-2 | /code-review | minor | server/src/modules/repo-intel/service.ts:177 | new | recordSync runs even when the index pass returns failed/degraded; comment says "finished its index pass" (AC-22 literal text is met: the job completes) | fix (user: comment only) | closed (F2, d62d3aa) |
| R1-3 | /code-review | major | client/src/app/repos/[repoId]/pulls/[number]/page.tsx:167 | pre-existing (SPEC-04) | brief built right after a push shows as stale: list head_sha lags detail_head_sha | fix (user) | reverted in round 3 (c583e01) → follow-up |
| R1-4 | /code-review | minor | server/src/adapters/docs/index.ts:24 | pre-existing (6492ebf/earlier) | FS concurrency limiter can briefly exceed FS_CONCURRENCY | fix (user) | closed (F4, d62d3aa) |
| R1-5 | /code-review | minor | client/src/components/run-cost/helpers.ts:24 | pre-existing (SPEC-04) | formatTokensCompact(999_600) → "1000K" instead of "1M" | fix (user) | closed (F5, d62d3aa) |
| R1-6 | /code-review | minor | server/src/modules/brief/domain/budget.ts:43 | pre-existing (SPEC-04) | no total cap on attached docs read for a brief; fitBudget re-renders multi-MB docs per probe | fix (user) | closed (F6, d62d3aa) |


## Implementation log — fix round 1
- F1 (R1-1) ✅ 2026-12-10 — repo-intel/{repository,service,routes}.ts: `activeJobId` in repo-intel's own repository, `RepoIntelService.enqueueResync` joins a queued/running RESYNC job (workspace-scoped), route keeps the 202 shape; test/repo-intel-resync.test.ts "R1-1"; verify: test related → pass
- F2 (R1-2) ✅ 2026-12-10 — repo-intel/service.ts: comment only (footer reports files on disk, not the index)
- F3 (R1-3) ✅ 2026-12-10 — pulls/repository.ts `replaceDetail` also sets `headSha`; test/pulls-replace-detail.test.ts "R1-3"; verify: pass
- F4 (R1-4) ✅ 2026-12-10 — adapters/docs/index.ts limiter hands the slot to the waiter (`createLimiter` exported); test/docs-source.test.ts "R1-4"; verify: pass
- F5 (R1-5) ✅ 2026-12-10 — client run-cost/helpers.ts unit picked after rounding; helpers.test.ts "R1-5"; verify: pass
- F6 (R1-6) ✅ 2026-12-10 — context/{constants,service}.ts `BRIEF_DOCS_MAX_CHARS` (256k) caps docs read by `resolveForBrief`; test/context-service.test.ts "R1-6"; verify: pass
- Final: agent-check server → typecheck, 472 passed, arch; client → typecheck, lint, 336 passed, arch

## Review round 2
Scope: files changed in fix round 1 (cd6bec7..d62d3aa). Sources: architecture-reviewer re-review (0 findings, arch:check clean) · /code-review medium (8 files).
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R2-1 | /code-review | minor | server/src/modules/repo-intel/service.ts:178 | new | clone moved but index pass throws → last sync not recorded. Orchestrator: the job then ends failed, and AC-22 records only on a successful job, so current behaviour follows the spec; only the R1-2 comment wording is loose | fix (user: comment only) | closed (F1, 6a15a12) |
| R2-2 | /code-review | major | server/src/modules/repo-intel/service.ts:186 | new (R1-1, T5) | join check is not atomic: two near-simultaneous POST /repos/:id/resync, or a context reindex racing a repo-intel resync, both see no active job and both enqueue → two git syncs on one clone | fix | closed (F2, 6a15a12) |
| R2-3 | /code-review | major | server/src/modules/repo-intel/service.ts:213 | new (T3) | claim: resync_no_clone / resync_sync_failed are retried by withRetry. Orchestrator verified false: handler throws a plain Error, defaultIsRetryable (platform/resilience.ts) retries only status 429/5xx or ECONNRESET/ETIMEDOUT/ENOTFOUND | not a bug (verified) | closed |
| R2-4 | /code-review | major | server/src/modules/pulls/repository.ts:205 (+ list upsert :82) | new (R1-3) | list-sync upsert still writes excluded.head_sha unconditionally; a list payload fetched before a detail refresh can move head_sha back (B → A) | fix | reverted in round 3 (c583e01) → follow-up |
| R2-5 | /code-review | minor | server/src/modules/context/service.ts:171 | new (T5) | reindex POST walks the clone (countDocs) before recording `starts` and enqueuing: slow POST on a big clone, throttle window opens only after the walk | fix (user) | closed (F4, 6a15a12) |
| R2-6 | /code-review | minor | server/src/adapters/docs/index.ts:112 | pre-existing | O_NOFOLLOW guards only the last path component; a directory swapped for a symlink between stat and open is followed | defer | follow-up |
| R2-7 | /code-review | minor | client/src/components/run-cost/helpers.ts:26 | pre-existing | formatTokensCompact prints negative values in full ("-12000") | defer | follow-up |


## Implementation log — fix round 2
- F1 (R2-1) ✅ 2026-12-10 — repo-intel/service.ts: comment only (last sync recorded when the resync job completes; failed/degraded IndexResult counts, a throwing index pass does not)
- F2 (R2-2) ✅ 2026-12-10 — platform/jobs.ts `JobRunner.enqueueOnce` (synchronous in-process claim per workspace+kind+key, released when the job settles); repo-intel `enqueueResync` and context compose `reindex.enqueue` both go through it (key = repoId); context reports `joined` when the slot was already claimed; tests "R2-2" in jobs-runner / context-service / repo-intel-resync (R1-1 mock updated); verify: test related → pass
- F3 (R2-4) ✅ 2026-12-10 — pulls/repository.ts list upsert keeps head_sha when detail_head_sha differs and excluded.updated_at <= stored updated_at (detail write does not touch updated_at; a real push bumps it, so a newer list head still moves); test "R2-4" in pulls-replace-detail.test.ts (asserts the SQL, no DB); verify: pass
- F4 (R2-5) ✅ 2026-12-10 — context/service.ts: countDocs started un-awaited, `starts` recorded and job enqueued first, "before" awaited inside the fire-and-forget chain; test "R2-5"; verify: pass; context.it.test.ts 26 passed
- Final: agent-check server → typecheck, 478 passed, arch

## Review round 3
Scope: files changed in fix round 2 (d62d3aa..6a15a12). Sources: architecture-reviewer re-review (0 findings) · /code-review medium (5 files).
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R3-1 | /code-review | major | server/src/modules/context/index.ts:20,31 | new (G1, 22c9df1) | `warn: log.warn` passed unbound; pino needs `this` → the never-throw catch in resolveForRun / resolveForBrief throws TypeError → review run / brief 500 on a docs failure (orchestrator verified the unbound reference) | fix (user) | closed (F1, c583e01) |
| R3-2 | /code-review | major | server/src/modules/pulls/repository.ts:211 | new (R1-3) | replaceDetail writes head_sha unconditionally; a slow detail fetch can store an older head over a newer polled head, and the R2-4 guard then keeps it | revert R1-3/R2-4 (user) | closed (reverted, c583e01) |
| R3-3 | /code-review | major | server/src/modules/pulls/repository.ts:85 | new (R2-4) | R2-4 CASE guards only when detail_head_sha differs; a stale list page equal to the old detail head still moves head back; updated_at/title/status also regress | revert R1-3/R2-4 (user) | closed (reverted, c583e01) |
| R3-4 | /code-review | major | server/src/platform/jobs.ts (enqueueOnce) | new (R2-2) | slot freed when `done` settles, but a JobRunner timeout (120 s) only rejects the race — the resync handler keeps syncing/indexing; next Resync starts a second git sync on the same clone | fix (user) | closed (F3, c583e01) |
| R3-5 | /code-review | minor | server/src/modules/context/service.ts:228 | new (R2-2) | `starts` is recorded even when enqueueOnce only joins → a later reindex can get 429 for a start that never happened | fix (user) | closed (F4, c583e01) |
| R3-6 | /code-review | minor | server/src/modules/context/service.ts:227 | new (R2-5) | un-awaited before-count can overlap git reset → docsBefore in the finish log is wrong (observability only) | fix (user) | closed (F5, c583e01) |
| R3-7 | /code-review | minor | server/src/platform/jobs.ts failOrphaned / app.ts | new (T6) | a second API process on the same DB reaps the first one's live jobs (single-instance assumption, plan T6 risk) | defer | follow-up |
Stop — no convergence (SKILL R5): the head_sha race (R1-3 → R2-4 → R3-2/R3-3) reopened a second time, and the extended round limit (3) is reached.



## Implementation log — fix round 3
- F1 (R3-2/R3-3) ✅ 2026-12-10 — reverted: pulls/repository.ts restored to cd6bec7; deleted test/pulls-replace-detail.test.ts; head_sha fix is a follow-up
- F2 (R3-1) ✅ 2026-12-10 — context/index.ts: `warn: (obj, msg) => log.warn(obj, msg)` in both resolvers; new test/context-resolver-log.test.ts "R3-1"
- F3 (R3-4) ✅ 2026-12-10 — platform/jobs.ts: per-job promise of all handler attempts; `enqueueOnce` releases the slot only after the job and its handlers settled (a joiner after a timeout gets the failed row's id, work still running); test "R3-4"; two R2-2 tests now poll with vi.waitFor (release takes more ticks)
- F4 (R3-5) ✅ 2026-12-10 — context/service.ts: joined enqueue clears `starts`; test "R3-5"
- F5 (R3-6) ✅ 2026-12-10 — context/service.ts: docsBefore dropped from the finish log; R2-5 test also asserts no walk before enqueue
- Final: agent-check server → typecheck, 479 passed, arch; context.it.test.ts 26 passed

## Review round 4 (short check of fix round 3, no fix round agreed)
Scope: server/src/platform/jobs.ts, server/src/modules/context/{index,service}.ts. Source: /code-review medium.
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R4-1 | /code-review | major | server/src/platform/jobs.ts:136 | new (R3-4) | a handler that never settles holds the enqueueOnce slot forever: every later reindex/resync of that repo joins a failed row until restart; handlerRuns entry leaks (trade-off flagged in fix round 3) | fix (user) | open |
| R4-2 | /code-review | minor | server/src/platform/jobs.ts:76 | new (R3-4) | `running.then` on a handler that returns a non-Promise throws TypeError (all prod handlers are async) | fix (user) | open |
| R4-3 | /code-review | minor | server/src/modules/context/service.ts:171 | new (T5) | throttle start not cleared when the started job fails → 429 for ~30 s after a fast failure | fix (user) | open |
| R4-4 | /code-review | minor | server/src/modules/context/service.ts:337 | new (R1-6) | BRIEF_DOCS_MAX_CHARS can be overshot by one whole doc (~2 MB) and a full batch is read before the check | fix (user) | open |
| R4-5 | /code-review | minor | server/src/modules/context/service.ts:281 | pre-existing | resolveForRun keeps full text of over-budget docs in memory | defer | follow-up |
| R4-6 | /code-review | minor | server/src/app.ts:91 | new (T6) | failOrphaned on every buildApp reaps another live instance's jobs (same as R3-7) | defer (dup R3-7) | follow-up |
| R4-7 | /code-review | minor | server/src/platform/jobs.ts:77 | pre-existing | clone/refresh jobs bypass the per-repo slot → git on one clone from two job kinds | defer | follow-up |


## Implementation log — fix round 4
- F1 (R4-1) ✅ 2026-12-10 — files: server/src/platform/jobs.ts, server/test/jobs-runner.test.ts; slot hold bounded by HANDLER_GRACE_FACTOR(2) × timeoutMs from job start; verify: test related → pass
- F2 (R4-2) ✅ 2026-12-10 — files: server/src/platform/jobs.ts, server/test/jobs-runner.test.ts; handler wrapped in Promise.resolve().then; verify: pass
- F3 (R4-3) ✅ 2026-12-10 — files: server/src/modules/context/service.ts, server/test/context-service.test.ts; r.starts cleared on failed job (only if still this start); verify: pass
- F4 (R4-4) ✅ 2026-12-10 — files: server/src/modules/context/service.ts, server/test/context-service.test.ts; crossing doc truncated to remaining budget; verify: pass; context.it.test.ts 26 passed; agent-check server: typecheck, 482 tests, arch green

## Follow-ups
- R1-3 / R2-4 (reverted) — `pull_requests.head_sha` lags `detail_head_sha` after a push, so a fresh brief can show stale; two in-place fixes opened new races. Needs its own design (compare-and-set on the head seen at fetch start). Pre-existing SPEC-04.
- R2-6 pre-existing — `O_NOFOLLOW` guards only the last path component in the docs adapter; a directory swapped for a symlink between stat and open is followed (`server/src/adapters/docs/index.ts:112`).
- R2-7 pre-existing — `formatTokensCompact` prints negative values in full (`client/src/components/run-cost/helpers.ts`).
- R3-7 / R4-6 — boot reaper `failOrphaned` assumes one API process per DB; a second process reaps the first one's live jobs.
- R4-5 pre-existing — `resolveForRun` keeps full text of over-budget docs in memory.
- R4-7 pre-existing — clone/refresh jobs bypass the per-repo `enqueueOnce` slot, so two job kinds can run git on one clone.
- Fix round 4 note — the `enqueueOnce` grace (2 × timeoutMs) is shorter than a job with retries ((retries+1) × timeoutMs); a retried transient git error can outlive the slot. Real fix: cancellable handlers (AbortSignal).
- R4-4 note — the doc batch (≤ 16) in which `BRIEF_DOCS_MAX_CHARS` is hit is still read in full; only the returned text is capped.
- Spec SPEC-05 left `approved` by the user (all 23 ACs verified met).

## Run summary
| Item | Value |
|---|---|
| Execution mode | multi-agent (2 groups: G1 server+shared, G2 client) |
| Agent runs | implementer ×6 (2 groups + 4 fix rounds), architecture-reviewer ×3, /code-review ×4, plan-verifier ×1 |
| Review rounds | 4 (limit 2, extended by the user twice; stopped once for no convergence on head_sha → reverted) |
| Findings | 27 total: fixed 16 net (incl. 4 pre-existing SPEC-04 items on user decision; +2 fixed then reverted: R1-3, R2-4) · closed by the revert 2 (R3-2, R3-3) · not a bug 1 (R2-3) · deferred 6 (R2-6, R2-7, R3-7, R4-5, R4-6, R4-7) |
| Architecture | 0 findings in all 3 reviews; arch:check clean server + client |
| AC coverage | 23/23 met (AC-11 removed in spec) — plan-verifier at c583e01; fix round 4 after it touched only jobs.ts / context service (checks green) |
| Checks (final, ac297f8) | server ✅ typecheck · 482 tests · arch; context.it 26 ✅ · client ✅ typecheck · lint · 336 tests · arch · shared ✅ in sync |
| Commits | 22c9df1 (G1) · cd6bec7 (G2) · d62d3aa (R1) · 6a15a12 (R2) · c583e01 (R3 + revert) · ac297f8 (R4) |
| Lesson for the workflow | /code-review on the whole branch pulled SPEC-04 fixes into this run; fixing pre-existing concurrency code in-run churned 3 rounds. Next time: review only `<run start>..HEAD`, and send pre-existing race fixes to their own spec. |

