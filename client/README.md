# `@devdigest/web` — the studio (Next.js 15)

The DevDigest UI: import repos, browse pull requests, run and read AI reviews,
and author agents. App Router + React Server/Client components, data via
**TanStack Query** hooks over the Fastify API. (This is the starter surface;
later milestones add the Skills, Memory, Eval, Blast/Brief, multi-agent, CI, and
dashboard screens.)

- **Stack:** Next.js 15 (App Router), React 19, TanStack Query, `next-intl`
  (messages in `messages/<locale>/*.json`), `recharts`, `mermaid`,
  `react-markdown`. UI primitives are vendored under `src/vendor/ui`
  (`@devdigest/ui`) and shared Zod contracts under `src/vendor/shared`
  (`@devdigest/shared`).
- **API base:** `NEXT_PUBLIC_API_BASE` (default `http://localhost:3001`), used by
  `src/lib/api.ts`. Every data hook lives in `src/lib/hooks/*`.
- **Run:** `pnpm dev` (`:3000`). **Test:** `pnpm test` (vitest + jsdom, fetch
  mocked — no API needed). **Typecheck:** `pnpm typecheck`.

## UI route map

Routes (`src/app/**/page.tsx`) and the API surface each leans on (via
`src/lib/hooks/*` → `src/lib/api.ts`):

```mermaid
flowchart TD
  ROOT["/"] -->|"useRepos → GET /repos"| PULLS["/repos/:repoId/pulls<br/>PR list"]
  ONB["/onboarding<br/>add repo"] -->|"POST /repos"| API[("Fastify API")]
  PULLS --> PR["/pulls/:number<br/>review detail<br/>(overview · diff · findings)"]

  AGENTS["/agents"] --> AGENT["/agents/:id<br/>editor (config)"]
  SETTINGS["/settings/:section<br/>API keys · models"]
  CONV["/repos/:repoId/conventions<br/>extract · accept · create skill"]
  CTX["/repos/:repoId/context<br/>project documents reader"]
  PERF["/agent-performance<br/>compare agents"]
  PERF -->|"row or View"| AGENT

  PULLS -->|"GET /repos/:id/pulls · /repos/:id/index-state"| API
  PR -->|"GET /pulls/:id · /reviews · /pulls/:id/comments · /pulls/:id/smart-diff<br/>POST /pulls/:id/review · /findings/:id/(accept|dismiss)"| API
  AGENTS -->|"/agents · /agents/:id"| API
  SETTINGS -->|"/settings · /providers"| API
  CONV -->|"/repos/:id/conventions(/extract|/skill) · PATCH /conventions/:id"| API
  CTX -->|"GET /repos/:id/context(/file|/sync) · POST /repos/:id/context/reindex · attachments GET · PUT"| API
  PERF -->|"GET /agents/performance · POST /ci/refresh"| API
```

### Agent Performance and usage stats (SPEC-10)

- `/agent-performance` (sidebar GLOBAL) compares the workspace's agents: summary cards with a line of runs
  over time, a table linking to each agent's Stats tab, and known cost split by agent and by model.
- The Stats tab of an agent adds top skills, findings by severity over time and by category, and a run
  history (trace for local runs, a GitHub link for CI runs). The skill Stats tab links to agent stats.
- All three keep the period in `?period=1|7|30` (30 when missing or unknown). **Sync CI** is on the page and
  the agent tab only: skill stats leave CI runs out.
- Shared pieces (period picker and hook, accept rate card, category ring, total cost, Sync CI button, tiles,
  time formatting) live in `src/components/stats`.
- Spec: [`specs/2026-12-24-agent-performance.md`](../specs/2026-12-24-agent-performance.md).

What the views show besides the numbers:

| Element | Behaviour |
|---|---|
| Range | Next to the period choice: the period and its start from `period_start`, then "now". The start has a time of day only for 1 day. |
| Times of day | 24-hour, browser time zone. Format them with the helpers in `components/stats/helpers.ts`. |
| Ring totals | The cost rings show the period's known total cost, the category ring the number of findings (`center` prop of the `Donut` primitive). |
| Accept rate | `AcceptRateTile`: a ring (none without decided findings) and "based on N decided local findings". |
| Agent icons | On the page, the table and the most active card (matched by `most_active_agent_id`) colour the icon like the agent's part of the "Cost by agent" ring, or neutrally if it has none. |
| Category legend | Count and share of each of the five categories, zeros included, in a fixed order; other stored categories follow. With no findings, only the empty text. |

While another period loads, the previous numbers stay, and their range, labels and (on the agent tab) run history
follow them, not the pressed button. The placeholder never crosses to another agent or skill (`previousPeriodOf`
in `src/lib/hooks/keys.ts`). If the new period fails to load, the view shows the error with **Retry**.

### Project Context

Specs: [`specs/2026-12-09-project-context.md`](../specs/2026-12-09-project-context.md),
[`specs/2026-12-10-project-context-reader.md`](../specs/2026-12-10-project-context-reader.md) (SPEC-05, the reader); server side in
[`server/src/modules/context/README.md`](../server/src/modules/context/README.md).

- `/repos/[repoId]/context` (`src/app/repos/[repoId]/context/page.tsx`) is a two-pane reader
  (`ContextReader`, full-height like the L05 design): a left panel headed with the page title and repo name
  (filter, **Resync**, file name over folder, active item boxed, totals footer at the bottom) and a reading pane with a toolbar (path, type, tokens, attached agents / skills) and
  **Preview** / **Edit** tabs, plus a footer with the file / token totals and the last clone sync
  (relative time · short SHA). Nav entry "Project Context" in `src/vendor/ui/nav.ts:26`.
- The shown document is in the URL (`?path=`, written with `router.replace`; the first document when
  missing). **Edit** keeps the changed text in page state (no browser storage) until
  **Save**, which calls `useSaveContextFile` (`PUT /repos/:id/context/file`) and writes it into the
  repo's local clone (no commit, no push; a resync discards it). `useDraftGuard` asks before unsaved
  changes are lost (another document, Resync, an in-app link) and arms the browser's leave-page prompt.
- **Resync** is `useContextResync` (`POST /repos/:id/context/reindex` starts or joins the repo's resync
  job, ≤ 1 start per repo per 30 s → 429): it polls `GET /repos/:id/context/sync` while a job is queued /
  running (also one started elsewhere or before a reload) and, when it is done, invalidates the list,
  the document texts, the attachments and the sync state.
- A **Context** tab in the Agent editor and in the Skill detail renders the shared
  `ContextAttachTab` (`src/components/project-context/`) to attach and order documents; the
  preview uses `DocPreviewModal`.
- The Context tab shows a soft "large context" notice above `PROJECT_CONTEXT_LARGE_TOKENS` (20 000) effective
  tokens; nothing is capped (SPEC-01 rev 6).
- The run trace drawer shows a `ProjectContextSection` (included / missing; `over budget` only on traces
  stored before rev 6).
- Hooks: `src/lib/hooks/context.ts` (`useContextFiles`, `useContextFile`, `useContextSyncState`, `useContextResync`, `useSaveContextFile`, attachments).

### PR page — Files changed (M3 Smart Diff)

The Files changed tab (`DiffTab`) defaults to **Smart order**: files grouped by role (Core, Tests, Wiring,
Docs, Boilerplate; docs and boilerplate start collapsed) from `useSmartDiff` (`src/lib/hooks/smart-diff.ts`,
`GET /pulls/:id/smart-diff`). `?order=original` (the toggle) restores GitHub's flat list; the same fallback
applies while the smart diff loads or no longer matches the PR's files.

- After a review ran, group headers show `● N` (files with findings) and files get a dot; the latest
  round's findings (`usePrReviews`) sit under their line as `FindingCard`s, with a left stripe and a
  severity label. Findings whose line is not in the patch land in a block at the end of the file.
- One Show/Hide comments toggle (default shown) controls GitHub threads and finding cards.
- Run review, finding actions, run/review deletion and a run settling invalidate `reviews` and
  `pr-smart-diff`, so counters update without a reload.

Spec: `specs/m3-smart-diff.md`.

### PR page — Overview tab (M3 intent)

The Overview tab shows only the `IntentCard`
(`src/app/repos/[repoId]/pulls/[number]/_components/OverviewTab/_components/IntentCard/`), fed by
`usePrIntent` / `useDeriveIntent` (`src/lib/hooks/intent.ts`, `GET`/`POST /pulls/:id/intent`):

- **First open, no intent stored** → the card sends `POST {}` once and shows "Deriving intent…". A failed
  automatic derive is not retried; the card shows the error (or "Add a <provider> key in Settings") and a
  Derive button.
- **Intent stored** (even `stale` after new commits) → never re-derived automatically; refresh is the
  Re-derive button (`POST {force: true}`).
- Starting a review also derives intent on the server when it is missing or the head moved; run start and
  settle invalidate the `prIntent` query.
- The raw PR description is not shown — it is one of the intent sources (a chip on the card).

Findings with `scope: 'out'` that survived the filter carry an "Out of scope" badge; each run shows
"N out-of-scope finding(s) hidden" linking to its trace. Spec: `specs/m3-intent-card.md`.

### PR page — Blast radius (M4)

The Overview tab is a two-column grid: `IntentCard` | `BlastRadiusCard`
(`…/OverviewTab/_components/BlastRadiusCard/`), fed by `usePrBlast` / `usePrHistory` / `useBlastResync`
(`src/lib/hooks/blast.ts`, `GET /pulls/:id/blast`, `GET /pulls/:id/history`, `POST /repos/:id/resync`):

- Stat row (symbols · callers · endpoints · crons), a collapsible tree per changed symbol with `file:line`
  links to GitHub (`githubBlobUrl(full_name, indexed_sha ?? head_sha, …)`), endpoint and cron chips, and an SVG
  graph view (Tree | Graph switch). The caller cap in the caption comes from the response.
- A degraded index shows a badge with the reason; Resync (partial / failed / no data) polls `index-state` until
  `updatedAt` advances. `flag_off` shows only a hint.
- "Prior PRs touching these files" is collapsed and fetched only when opened; its failure never breaks the card.
- All strings live in `messages/en/blast.json`. Spec: `specs/m4-blast-radius.md`.

Cross-cutting chrome lives in `src/components/app-shell` (nav, breadcrumbs,
`g`-then-key shortcuts). Pages are thin; feature logic sits in colocated
`_components/<Name>/` folders, each with its own `*.test.tsx`.

## Testing

Component/interaction tests (`*.test.tsx`) run under vitest + jsdom with `fetch`
mocked, so they need neither the API nor a browser. The real browser journeys
(client + API + seeded DB) are covered by the deterministic agent-browser suite
in [`../e2e`](../e2e/README.md) and the `e2e-web.yml` workflow. See
[`../TESTING.md`](../TESTING.md).
