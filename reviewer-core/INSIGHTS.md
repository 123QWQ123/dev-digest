# Insights — reviewer-core
<!-- Maintained by the engineering-insights skill. Append-only: add bullets to the
     matching section, never edit or delete. Entry format:
     - YYYY-MM-DD · <specific lesson> — <why / fix> (`path:line`)
     Human review monthly: delete entries made stale by upgrades or deleted code,
     resolve contradictions. Versioned in git — revert a bad wrap-up there. -->

## What Works

## What Doesn't Work
- 2026-12-09 · Escaping only the exact `</untrusted>` left `</UNTRUSTED>` / `</untrusted >` able to close the block early (repo markdown is now injected whole via Project Context). `wrapUntrusted` must use `/<\/(untrusted\s*>)/gi`; test it via `wrapUntrusted` directly — `assemblePrompt` holds several untrusted blocks, so counting closing tags there mixes them up (`src/prompt.ts:49`)

## Codebase Patterns

## Tool & Library Notes
- 2026-11-28 · OpenRouter `/models` lists `:batch` variants (e.g. `anthropic/claude-haiku-5.5:batch`, ~65 of 440) that only the Batch API serves — chat/completions answers 404 "cannot be used with the chat/completions endpoint". `listModels` drops them via `isBatchOnly`, so neither the agent nor the Feature Models picker offers them; a workspace that already saved one must re-pick (`src/llm/openrouter.ts:139`)
- 2026-11-28 · OpenRouter `$0/$0` token price ≠ free: `google/lyria-3-*` (music) bill per song/clip, yet `pricing.prompt/completion` are `"0"`. Their `architecture.output_modalities` is `['text','audio']` — so "has text" doesn't filter them; `listModels` drops any model with a NON-text output via `isNonTextOutput` (exempting `openrouter/*` routers, which report `['text','image']`) (`src/llm/openrouter.ts`)
- 2026-12-03 · Zod 3 `.catch(x)` widens a schema's INPUT type to `unknown`, so a `Finding` with `scope: z.enum(…).nullable().catch(null)` no longer fits `z.ZodType<T>` (input defaults to `T`). Helpers taking a schema must be typed `z.ZodType<T, z.ZodTypeDef, unknown>` (`src/llm/structured.ts:19`)
- 2026-12-10 · OpenAI SDK takes per-request `{ signal, timeout }` as the 2nd argument of `chat.completions.create`; a per-request `timeout` overrides the client default (90 s). `OpenRouterProvider` also calls `req.signal?.throwIfAborted()` before each attempt so no repair request starts after an abort (`src/llm/openrouter.ts:70,94`)
- 2026-12-11 · OpenRouter without `max_tokens` reserves credits for the model's whole output limit (65 536 on `anthropic/claude-sonnet-5.5`) and answers 402 "requires more credits, or fewer max_tokens" on a small balance, even for a ~$0.04 review. `completeStructured` now always sends `max_tokens` (default `DEFAULT_MAX_TOKENS` 16 000) (`src/llm/openrouter.ts`)

## Recurring Errors & Fixes
- 2026-12-03 · `test/run.test.ts` imports the server's adapter mocks, so anything those mocks import by package name must resolve here too: after `parseUnifiedDiff` moved into this package, the server mocks import `@devdigest/reviewer-core` and the whole file failed to load until `vitest.config.ts` aliased that name to `src/index.ts` (`vitest.config.ts:11`)
- 2026-12-11 · Claude 4.7+ via OpenRouter (`anthropic/claude-opus-4.7`, `…-sonnet-5.5`, `…-haiku-5.5`, `…-fable-5.2`): `supported_parameters` has no `temperature`, so with `provider.require_parameters: true` (brief, intent) OpenRouter finds no endpoint, and Anthropic itself 400s on it. `completeStructured` sends `temperature` only when `acceptsTemperature(model)` (`src/llm/openrouter.ts`)

## Session Notes
- 2026-12-11 · OpenRouter provider drops `temperature` for Claude 4.7+; `docs/agent-prompts/choosing-a-model.md` table moved to Claude 5.5 with OpenRouter prices of that day (`src/llm/openrouter.ts`)

## Open Questions
- 2026-11-27 · AGENTS.md says "NO I/O here", but `OpenRouterProvider` lives in reviewer-core and calls `fetch` (`/models`, completions); server's container imports it from `@devdigest/reviewer-core`. Decide: move it to `server/src/adapters/llm/` (onion: adapters are infra) or document it as the one sanctioned exception (`src/llm/openrouter.ts:124`)
- 2026-11-27 · Resolved (supersedes the 2026-11-27 OpenRouter question): keep `OpenRouterProvider` in reviewer-core — the CI runner (GitHub Action) runs this package directly and needs it, so moving it to server/adapters would break CI. Onion-wise it's fine: `review/run.ts` never imports it, the provider is injected; documented as the one sanctioned adapter in AGENTS.md (`src/llm/openrouter.ts:12`)
