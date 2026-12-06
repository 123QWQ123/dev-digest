# mcp-server — @devdigest/mcp-server (stdio MCP over the local API, npm)

Flow: MCP client → stdio JSON-RPC → `server.ts` (5 tools) → `tools/*` → `infra/http-api.ts` → DevDigest API :3001.

## Commands
`npm test` (vitest, hermetic: fake fetch/clock, in-memory client) · `npm run typecheck` · `npm run inspect`
(MCP Inspector; needs the API running: `./scripts/dev.sh --no-client`). No build: runs via tsx.

## Where things are
- `src/domain/` — pure: `schemas.ts` (flat inputs, outputs derived from shared), `resolve.ts` (repo/agent/pr/run),
  `findings.ts` (`toRunOutput`, shared by run_agent_on_pr and get_findings), `errors.ts` (`ToolError` + next step),
  `ports.ts` (`DevDigestApi`, `Clock`), `text.ts` (sanitising)
- `src/infra/` — `http-api.ts` (allowlist, safeParse with shared), `config.ts` (loopback guard), `clock.ts`
- `src/tools/` — one use case per tool (`get-blast-radius.ts` returns the route's map as is, with only safety caps); `wait-for-run.ts` polls `GET /pulls/:id/runs`
- `src/server.ts` — `McpServer`, `INSTRUCTIONS`, descriptions, registration; `src/index.ts` — stdio entry

## Gotchas
- stdout is the protocol: never `console.log` / `process.stdout.write` in `src` (`test/boundaries.test.ts`).
  Logs go to stderr. Launch with the tsx binary + `--tsconfig`, never `npm start`, for MCP clients.
- `@devdigest/shared` comes from `../server/src/vendor/shared` via tsconfig `paths` and the vitest alias, and
  `zod` is aliased to THIS package's copy — one zod instance. Import only contracts from shared; never
  `server/src/modules|db|adapters|platform`, `drizzle-orm` or reviewer-core.
- A shared contract change can break this package: CI runs on `server/src/vendor/shared/**` too.
- Input schemas are flat scalars with NO zod bounds: SDK input-validation errors carry no "Next step:".
  Clamp numeric options (`clampedInt`), validate `repo`/`pr` in the handler with a `ToolError`.
- Errors are returned without `structuredContent` (SDK skips output validation only when `isError`).
- `registerTool` is called through the narrow `register()` wrapper in `server.ts`: the SDK generics with
  shared-derived schemas make `tsc` run out of memory.
- Lockfile and dependencies are installed by the user / main session (agents cannot run `npm install`).

## Do not touch without discussion
- The HTTP allowlist (9 routes, incl. `GET /pulls/:id/blast`) and `{agentId}`-only POST (`src/infra/http-api.ts`), the loopback guard (`src/infra/config.ts`).
- `INSTRUCTIONS` and tool descriptions in `src/server.ts` — they are the tool-search signal; keep them 1–2
  sentences and pointing at `list_agents`.

## Use when
- Tools, connection, permissions → read `README.md`; behaviour and acceptance → read `specs/m4-mcp.md`
- Which API routes exist → read `../server/README.md` ("API map")
- Writing tests → read `../TESTING.md`
- Before starting ANY work here → read `INSIGHTS.md` (mandatory)
