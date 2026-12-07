# M4 — Blast Radius (client)

## Goal
A "Blast radius" block on the PR Overview tab: changed symbols, their callers (file:line linking to GitHub) and the
HTTP endpoints / cron jobs that depend on them. Reads `GET /pulls/:id/blast`; the same map is returned by the MCP tool.

## Layout
Overview becomes a two-column grid: Intent | Blast radius. `page.tsx` passes `repoId`, `repoFullName`, `headSha`.

## Behaviour
- Header with title, degraded badge, Tree | Graph switch (`aria-pressed`).
- Stat row: symbols · callers · endpoints · crons (from `stats`).
- Tree: each symbol collapses/expands (`aria-expanded`); under it `file:line` rows linking to
  `githubBlobUrl(full_name, indexed_sha ?? headSha, file, line)` (`target=_blank`), the caller function on the right;
  endpoints (blue, globe) and crons (amber, clock) as separate chips; when `truncated`, a caption uses
  `limits.max_callers_per_symbol` from the response.
- Graph: own SVG, three columns (symbol → caller function → endpoint/cron), node cap `GRAPH_MAX_NODES`, legend,
  `role="img"` with `aria-label`; caller nodes are links.
- Prior PRs: collapsed block from `GET /pulls/:id/history`; its failure does not break the card.
- Resync: shown for `index_partial` / `index_failed` / `no_data`; `flag_off` shows only a hint. After
  `POST /repos/:id/resync` poll index-state until `updatedAt` grows (≤180 s), then invalidate blast and index state.

## States
loading · error + retry · no symbols · no callers (`blast.noDownstream`) · degraded (+resync) · flag_off · full.

## i18n and data
All strings in `messages/en/blast.json` (`callerCount` as ICU plural). Hooks in `lib/hooks/blast.ts`
(`usePrBlast`, `usePrHistory`, `useBlastResync`), keys `prBlast`, `prHistory` in `keys.ts`.

## Acceptance
Exact link `https://github.com/acme/api/blob/<indexed_sha>/src/a.ts#L23`; limits not hard-coded; states above covered
by RTL tests.
