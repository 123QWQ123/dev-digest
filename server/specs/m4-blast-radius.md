# M4 — Blast Radius (server)

## Goal
Show, for a PR, which symbols the changed files declare, who calls them (file:line) and which HTTP endpoints and
cron/jobs depend on those callers. Data comes from the precomputed repo-intel index: no LLM, no re-parse of the repo.

## Scope / Non-goals
- In: `blast` module with `GET /pulls/:id/blast` → `BlastRadiusReport` and `GET /pulls/:id/history` → `PrHistoryReport`;
  pure `buildBlastReport`; repo-intel facade fixes (see below); new `GitHubClient.listPullsTouchingPaths`.
- Out: indexer/extractor changes (endpoints are detected on a single line only), transitive callers, new tables or
  migrations, writing `PrBrief`, new dependencies.

## Routes
| Route | Response | Errors | External calls |
|---|---|---|---|
| `GET /pulls/:id/blast` | `BlastRadiusReport` | 404 unknown PR / other workspace; 422 non-uuid | none: `pr_files` + `repoIntel.getBlastRadius(..., { fallback: false })` |
| `GET /pulls/:id/history` | `PrHistoryReport` | 404; 422 | one GraphQL query per `(prId, head_sha)`, 10 min cache, rate limit 30/min |

## Behaviour
`buildBlastReport({ result, changedFileCount, maxCallersPerSymbol })` is pure:
1. Group callers by `viaFile::viaSymbol` (`viaFile` = declaring file).
2. Drop a caller whose file equals the group's declaring file.
3. De-duplicate within a group by `(file, name)`, keeping the smallest line.
4. A caller of two symbols shows in both groups but counts once in `stats.callers` (by `file::name`).
5. Sort callers by rank desc, file, line; cap to `maxCallersPerSymbol`, set `truncated`.
6. `endpoints_affected` / `crons_affected` = union of `factsByFile[caller.file]` over the group's callers, kept apart.
7. Groups sorted by best rank desc, caller count desc, symbol; groups without callers are omitted.
8. `changed_symbols`: symbols with downstream first, then the rest; listed cap 100, `stats.symbols` is the full count.
9. `summary` is built from numbers (no model); empty and degraded cases have their own wording.

Depth is 1 (direct callers only): the facade does not run BFS for blast; `BFS_DEPTH` is used by `getCriticalPaths`
only. The response carries `limits: { max_callers_per_symbol, depth: 1 }`, both taken from code.

```mermaid
flowchart LR
  R[blast/routes] --> C[blast/compose] --> S[blast/service]
  S --> D[domain/build-report]
  S -->|fallback:false| RI[repo-intel facade]
  C --> H[history-service] --> GH[GitHub GraphQL]
```

## Index state mapping
| State | `degraded` | `reason` | data |
|---|---|---|---|
| full | false | null | yes |
| partial | true | `index_partial` | yes |
| failed | true | `index_failed` | no |
| degraded (state) | true | `degradedReason ?? 'no_data'` | no |
| no state | true | `no_data` | no |
| flag off | true | `flag_off` | no |

`indexed_sha` = `repo_index_state.last_indexed_sha`; links in the UI use it (fallback `head_sha`). Line numbers come
from the default-branch index, not the PR head.

## Facade changes (repo-intel)
- `getBlastRadius(repoId, files, opts?: { fallback?: boolean })`, default `true`; `false` never touches `codeIndex`
  or the clone.
- The per-symbol cap is applied per `(viaFile, viaSymbol)` group, not globally; `BlastResult.truncated` lists capped groups.
- `getResolvedCallers` returns `declFile`, exposed as `viaFile`.
- `resyncRepo` runs a full index when the state is not `full` (previously partial stayed partial).

## Acceptance
P1: ≥2 callers and ≥1 endpoint on a PR that changes a shared helper; empty state text; degraded badge with reason.
P2: no LLM and no `db` in module deps; facade called once with `{ fallback: false }`; declaring file never in its own
callers; response validated by `BlastRadiusReport` and parses as `BlastRadius`; limits come from the response.
