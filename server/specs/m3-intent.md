# M3 — Intent Layer (server)

## Goal
Know why a PR exists before reviewing it. Derive `{summary, in_scope, out_of_scope}` once per PR head,
store it, show it, feed it to every reviewer as untrusted context, and use it to hide low-value
out-of-scope remarks without ever hiding serious defects.

## Scope / Non-goals
- In: `intent` module (GET/POST `/pulls/:id/intent`), derivation on review, `pr_intent` cache by head SHA,
  `findings.scope`, `reviews.out_of_scope_dropped`, trace `intent` + `dropped`.
- Out: CI runner intent, external link fetching, `model-router.ts`, PR Brief, e2e flow.
- Decision: intent cost counts in the PR total (`totalPrCost`) through cumulative `pr_intent.cost_usd_total`.

## Data (migration 0016)
- `pr_intent` + head_sha, derived_at, confidence, sources (refs + counts, never content), prompt_tokens,
  provider, model, tokens_in/out, cost_usd (NULL = unknown, last derivation), cost_usd_total (sum of known costs
  of every derivation). `intent` column = summary.
- `findings.scope` (`in|out|NULL`); `reviews.out_of_scope_dropped int not null default 0`.

## Sources
| Source | Rule |
|---|---|
| title, description | from `pull_requests` |
| issues | `closes/fixes/resolves #N` (≤3); else first bare `#N` (weak). GitHub unavailable → `unresolved` |
| plan/spec | `docs/plans/*.md`, `<dir>/specs/*.md`, `e2e/docs/specs/*.md` or same-repo blob URL; read at `pr-<n>` via `GitClient.readFileAt` after `fetchPullHead`; ≤3 files × 8 000 chars; no clone / read failure → `unresolved` |
| commits | `pr_commits.message`, capped |
| outline | `diffOutline`: paths, +/-, hunk headers; never hunk bodies |
| external links | not fetched; host recorded as `unresolved` |

Confidence: `high` = meaningful description + strong issue/plan/spec; `medium` = description only;
`low` = otherwise; any unresolved plan/spec/external caps at `medium`; the model can only lower it.

## Flow
- Manual: `POST /pulls/:id/intent {force?}` → load PR, commits, diff → sources → `review_intent` model
  (default openrouter / deepseek/deepseek-v4-flash) → `completeStructured(schemaName 'Intent',
  requireParameters: true)` → clamp → upsert → `PrIntent`.
- Review: after the diff loads, `getOrDerive` (re-derive when missing or head SHA changed). Failure → Live Log
  warning, review continues without intent.
- Concurrency: one in-flight promise per `pr_id:head_sha`; manual POSTs and reviews join it; 409
  `intent_in_progress` only for a second manual `force` POST while a `force` derivation runs.

## Scope filter (decision, security-critical)
Applied in reviewer-core after grounding, only when intent exists and confidence ≠ `low`:
keep `in`/`null`; keep `out` CRITICAL and `out` category security/bug; drop `out` WARNING/SUGGESTION; if every
`out` finding would be dropped, keep the most serious one. Score is recomputed from survivors. Drops are
persisted in `RunTrace.dropped` (reason `out_of_scope`) and counted in `reviews.out_of_scope_dropped`.
`INJECTION_GUARD` is unchanged. Low-confidence intent never drops findings (labels are kept for the UI).

## API
| Method | Path | Behaviour |
|---|---|---|
| GET | `/pulls/:id/intent` | `PrIntent \| null`; `stale` = stored head ≠ PR head; 404 other workspace |
| POST | `/pulls/:id/intent` | `{force?}`; 200 `PrIntent`; 409 `intent_in_progress`; 422 `llm_key_missing`; 502 classifier failure (OpenRouter 404 → hint to pick another model); 10/min |

## Logging
Live Log + pino: provider, model, sources `{kind, ref, tokens, status}`, prompt_tokens, total, confidence,
cache, tokens/cost (manual). Never: description/issue/plan text, diff bodies, keys, full external URLs.
Bodies of findings dropped as out of scope live only in `RunTrace.dropped` (the audit trail for misses).

## Acceptance criteria
- `test/intent.it.test.ts`: derive, cache hit, stale, force, 404 (unknown id and another workspace's PR), 409
  (second concurrent force; a plain POST joins), 422 `llm_key_missing`, 502, `requireParameters`, no bodies in the
  stored row / response (log redaction: `test/intent-service.test.ts`).
- `test/pulls-routes.it.test.ts`, `test/pulls-status.test.ts`: intent cost in the PR total; another workspace's
  intent rows never counted.
- `test/reviews.it.test.ts`: scope persisted, out-of-scope WARNING dropped and counted, CRITICAL kept, review
  without intent on classifier failure, re-derive on new head SHA, trace `dropped`/`intent`.
- `test/intent-refs.test.ts`, `test/git-adapter-safety.test.ts`: ref parsing, path allowlist, traversal.

## Open questions
- none (2026-12-03: intent cost counted in the PR total; no e2e flow).
