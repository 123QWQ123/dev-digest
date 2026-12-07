# Insights — mcp-server
<!-- Maintained by the engineering-insights skill. Append-only: add bullets to the
     matching section, never edit or delete. Entry format:
     - YYYY-MM-DD · <specific lesson> — <why / fix> (`path:line`)
     Human review monthly: delete entries made stale by upgrades or deleted code,
     resolve contradictions. Versioned in git — revert a bad wrap-up there. -->

## What Works
- 2026-12-06 · tsx applies this package's tsconfig `paths` to files outside it, including the bare `zod` import inside `../server/src/vendor/shared` — one zod instance, works without `server/node_modules` (verified by renaming it). Launch with `--tsconfig <abs>/tsconfig.json` so it works from any cwd (`tsconfig.json`)
- 2026-12-07 · A committed root `.mcp.json` with paths relative to the repo root (`command: mcp-server/node_modules/.bin/tsx`, `args: [mcp-server/src/index.ts]`) works: `claude -p --mcp-config .mcp.json --strict-mcp-config` from the root called `list_agents` for real. Project servers wait for a one-time approval (`claude mcp get devdigest` → Pending approval) (`../.mcp.json`)
- 2026-12-07 · Supersedes 2026-12-06 (tsx `paths` → `../server/src/vendor/shared`): the package no longer imports `@devdigest/shared` at all (mentor review: it must build without the server). Own zod schemas of the API responses live in `src/contracts/api.ts`; `npm run build` emits a standalone `dist/` and the live API still parses (`src/contracts/api.ts`)

## What Doesn't Work
- 2026-12-06 · zod bounds (`.min/.max/.positive/.uuid`) in a tool's input schema: the SDK turns the violation into `isError` with its raw message and no "Next step:". Keep inputs unbounded and clamp (`clampedInt`) or throw a `ToolError` in the handler (`src/domain/schemas.ts:34`)
- 2026-12-06 · Passing shared-derived zod schemas straight into the generic `McpServer.registerTool` made `tsc` run out of memory (4 GB heap). Register through the narrow `register()` wrapper; handlers stay typed (`src/server.ts:90`)
- 2026-12-06 · A real review of a large PR outlasts the 120 s default wait: PR #3 (290 files) took 157–243 s with deepseek-v4-flash, so `run_agent_on_pr` returns `status:"running"` and the model must call `get_findings` later. For big PRs pass `wait_seconds` up to 300 and give Claude Code a matching `MCP_TOOL_TIMEOUT`; the SDK client needs `resetTimeoutOnProgress` or a timeout above the wait (`src/domain/schemas.ts:32`)

## Codebase Patterns
- 2026-12-07 · The allowlist route count is repeated in README (text + mermaid), AGENTS.md, the spec and the `ALLOWED_ROUTES` length test — change them together (`src/infra/http-api.ts`)
- 2026-12-07 · Review contract expected by the course/mentor: `get_findings` → `{reviews: [{review_id, agent_id, agent_name, run_id, verdict, summary, score, model, created_at, total_findings, findings[{severity, category, title, file, start_line, rationale, suggestion}]}], total_findings, all_runs}`, default = latest review per agent; `run_agent_on_pr` returns the same review object at top level. Don't reshape it (`src/domain/schemas.ts`)

## Tool & Library Notes
- 2026-12-06 · @modelcontextprotocol/sdk 1.32.2: `validateToolOutput` returns early when `isError`, but a success result without `structuredContent` throws when the tool has an `outputSchema` — return errors without `structuredContent`. `InMemoryTransport` is `@modelcontextprotocol/sdk/inMemory.js`; progress = `extra.sendNotification({method:'notifications/progress', …})` only when `extra._meta.progressToken` is set (`src/server.ts`)

## Recurring Errors & Fixes

## Session Notes
- 2026-12-06 · M4 devdigest-mcp: package scaffold, 5 tools over the API, 168 hermetic tests, CI (`docs/plans/2026-12-06-m4-devdigest-mcp.md`)
- 2026-12-07 · Blast Radius: `get_blast_radius` calls `GET /pulls/:id/blast` and returns the route's map unchanged (safety caps only); allowlist 9 routes
- 2026-12-07 · Mentor follow-ups in PR #9: committed root `.mcp.json`, review contract (`reviews[]`, `total_findings`, `all_runs`, one review object), standalone package (own contracts, `tsc → dist`), output budget for findings

## Open Questions
- 2026-12-06 · Does `MCP_TOOL_TIMEOUT` in a `.mcp.json` `env` reach Claude Code, or only the server process? Verify in T9 (`README.md`)
- 2026-12-06 · Does the model see both the `content` JSON copy and `structuredContent` (double tokens)? Verify in T9
- 2026-12-06 · MCP Inspector's "Schema portability" check flags our nullable output fields (e.g. `agent_id`, `agent_name`, `summary`, `cost_usd` in get_findings / run_agent_on_pr / get_conventions): the SDK emits `"type": ["string","null"]`, legal JSON Schema that Claude Code accepts, but clients mapping onto a single-`type` dialect (OpenAPI subset, e.g. Gemini function calling) may drop the tool or the constraint. Input schemas are clean (0 errors). Left as is by user decision; revisit only if a non-Claude client must be supported — options: `anyOf` with a `null` branch (check whether the SDK's zod → JSON Schema conversion is configurable) or optional instead of nullable fields (a contract change) (`src/domain/schemas.ts`)
