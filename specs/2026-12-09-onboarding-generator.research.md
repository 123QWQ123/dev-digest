# Research — SPEC-02 Onboarding Generator

Companion to [2026-12-09-onboarding-generator.md](./2026-12-09-onboarding-generator.md). Collected
2026-12-09 by spec-creator (1 wave, 4 researchers) plus direct reads. Facts, not decisions.

## R1 — repo-intel rank and index state
- `file_rank` = PageRank over import edges (`pipeline/rank.ts`, git hotness always 0); fully
  recomputed on full index and on incremental refresh (delete + insert).
- `getRankedPaths` orders by `rank DESC` only, no tie-breaker (`repository.ts:451-461`).
- `getTopFilesByRank(repoId, n, {exclude})` (`service.ts:688-706`): `[]` when the repo-intel flag
  is off, `n <= 0` or no rows; over-fetches `max(n*10, 100)`; drops 14 junk substrings (tests,
  `.d.ts`, migrations, configs, eslint/prettier, fixtures) (`service.ts:~758-780`).
- `getCriticalPaths` (`service.ts:712-750`): 5 roots (`CRITICAL_PATH_ROOTS`), greedy 2 hops
  (`BFS_DEPTH`, `constants.ts:53`) → chains of 2–3 files; roots are NOT junk-filtered; `[]` with no
  edges or no chain ≥ 2.
- Index state: `GET /repos/:id/index-state` → `IndexState` (`types.ts:25-50`): status
  `full|partial|degraded|failed`, `filesIndexed`, `filesSkipped`, `lastIndexedSha`, `updatedAt`,
  `degradedReason` (`flag_off|index_failed|index_partial|repo_too_large|no_data`). Not in shared
  contracts; client subset in `client/src/lib/hooks/repo-intel.ts`.
- Indexed extensions only `.ts .tsx .js .jsx .mjs .cjs` (`vendor/shared/adapters.ts:262`).
- server/INSIGHTS.md:80 — a reindex at the same sha gave 478 vs 607 files; cause not investigated.

## R2 — system LLM feature patterns (intent, conventions)
- One `llm.completeStructured()` per feature; model via `resolveFeatureModel(ws, id)`.
- Adapter retries: transport `withRetry` (3 retries on 429/5xx/network, `platform/resilience.ts`)
  and schema re-prompts (`maxRetries ?? 2`, `adapters/llm/anthropic.ts:90-143`, same in openai and
  reviewer-core openrouter). Relevant to "exactly ONE call" (spec question #1).
- Failures: non-AppError → `ExternalServiceError` 502 (`conventions/service.ts:178-190`); intent
  maps missing key to 422 `llm_key_missing` (`intent/service.ts:371-382`); precondition 422s
  `repo_not_cloned`, `index_not_ready`.
- Budget pattern: per-source char caps + item counts, `… [truncated]`; intent records per-source
  `used|truncated|unresolved`.
- Untrusted: `wrapUntrusted(label, content)` and `INJECTION_GUARD` in `reviewer-core/src/prompt.ts`;
  `onboarding.system.md` already has the SECURITY paragraph.
- Cost: intent persists provider/model/tokens/cost on its row; conventions returns them in the
  response only. No `llm_calls` table. `onboarding` table has no cost columns.
- Concurrency: conventions `inFlight` set → 409 `extraction_in_progress`; intent joins in-flight
  promise. Both synchronous HTTP; no job/SSE.
- No workspace language setting (`{{language}}` in the template has no source).
- `sync_to_folder` is a settings flag only; nothing reads it.

## R3 — client building blocks
- Free route `/repos/[repoId]/onboarding`; `/onboarding` = Add repository, linked from `app/page.tsx`,
  `RepoNotFound`, `useShellContext`. `activeKeyFor` maps any `/onboarding` to `onboarding-tour`;
  no nav item has that key.
- Existing: `MermaidDiagram` (strict, silently `null` on invalid, unused), `githubBlobUrl`
  (needs a sha), `useRepoIntelStatus`, `RepoNotFound` pattern, `ToastProvider`, kit `Skeleton`,
  `EmptyState`, `ErrorState`, `Card`, `Tabs`, `Kbd`, `Markdown`; inline copy pattern ("Copied",
  1.5 s, `RunTraceDrawer`).
- Missing: onboarding hooks/page, accordion primitive, "On this page" nav, relative time with
  absolute tooltip, share-link feature, in-app file viewer.
- `onboarding.json` messages exist but are unused; `generate.body` describes different sections.

## R4 — deterministic inputs
- No facts extractor (stack, scripts, compose, `.env.example`) exists; the prompt template assumes
  one. Run commands need a new reader or the model over raw excerpts.
- Reusable: repo map (`getRepoMap`, used by the review prompt), `file_facts.endpoints` (no
  repo-wide read method), accepted conventions (`ConventionsService.list`), docs adapter
  `container.docs` (`ProjectDocsSource`: list/stat/read markdown, symlink-safe; root `README.md`
  reachable through `read`, not via SPEC-01 routes — not executed).
- Clone: `repos.clone_path`, default branch; last synced sha not stored (closest:
  `repo_index_state.last_indexed_sha`).
- No onboarding route, service, client hook or MCP contract.
