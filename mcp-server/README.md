# mcp-server — `@devdigest/mcp-server`

A local **stdio MCP server** that lets an MCP client (Claude Code, MCP Inspector) review a pull request
with a configured DevDigest agent and get DevDigest's real, grounded findings — not model guesses.

It is a **thin wrapper over the DevDigest HTTP API** (`127.0.0.1:3001`): no database access, no server
code imported. Validation, workspace scoping and every business rule stay in the server. Behaviour and
acceptance criteria: [`specs/m4-mcp.md`](specs/m4-mcp.md). Plan: [`../docs/plans/2026-12-06-m4-devdigest-mcp.md`](../docs/plans/2026-12-06-m4-devdigest-mcp.md).

## Tools

| Tool | What it does | Writes? |
|---|---|---|
| `list_agents` | Reviewer agents configured in DevDigest — the source of a valid `agent` id | no |
| `run_agent_on_pr(repo, pr, agent)` | Starts a review, waits (≤ ~120 s by default) and returns the verdict and findings | **yes — the only one** |
| `get_findings(repo, pr, run_id?, agent?)` | Concise verdict of an already finished run (latest finished one by default) | no |
| `get_conventions(repo)` | Coding conventions extracted and accepted in DevDigest (M2 / L02) | no |
| `get_blast_radius(repo, pr)` | PR impact map from the precomputed code index: changed symbols, callers (`file:line`), endpoints and cron jobs — the same map as the studio's Overview tab | no |

Typical flow for *"Review PR #3 with Security Reviewer, any critical findings?"*:
`list_agents` → `run_agent_on_pr` → (optionally) `get_findings` with `min_severity: "CRITICAL"`.

### Design rules

- **Result, not operation** — `run_agent_on_pr` creates the run, waits and returns findings in one call.
  On timeout it returns `status: "running"` + `run_id`, and `get_findings` reads it later.
- **Flat arguments** — `repo` (`"owner/name"`, or the repo id from the studio URL `/repos/<id>/…`), `pr` (number),
  `agent` (id) are separate scalars. String arguments are trimmed.
- **Concise structured output** — `structuredContent` with only the needed fields (default ≤ ~2k tokens,
  worst case < 36 000 chars); `detail: "full"` adds rationale and suggestion.
- **Errors lead on** — every error is `isError: true` with `… Next step: <tool or action>`.
  Out-of-range numeric options are clamped, not rejected.
- **No list duplicates** — there is no `list_repos` / `list_prs`: `gh pr list` already returns PRs with auth
  at zero MCP tokens. `list_agents` exists because only DevDigest knows the agent configuration.

## Run

The DevDigest API must be running: `./scripts/dev.sh --no-client` from the repo root.

```sh
cd mcp-server
npm install
npm run inspect     # MCP Inspector against the stdio server
```

`DEVDIGEST_API_URL` (default `http://127.0.0.1:3001`) accepts only loopback `http` URLs; anything else
exits with code 1 before the server starts.

## Connect to Claude Code

Use the tsx binary directly — **not** `npm start`: npm prints a banner to stdout, which breaks the
JSON-RPC stream.

```sh
claude mcp add devdigest --scope local -- \
  <abs>/mcp-server/node_modules/.bin/tsx \
  --tsconfig <abs>/mcp-server/tsconfig.json \
  <abs>/mcp-server/src/index.ts
```

`--scope local` keeps the server private to this project and out of other chats; nothing is committed.
The root `.mcp.json` is personal and untracked — don't commit it.

A review can take minutes. Give Claude Code a tool timeout above the default wait
(`MCP_TOOL_TIMEOUT` ≥ `240000` ms) in `.claude/settings.local.json` → `env`, or `export` it before `claude`.
An `env` entry in `.mcp.json` / `claude mcp add -e` most likely reaches only the MCP server process, not
Claude Code (to be verified). Without it nothing is lost: a cut-off call still leaves the run, and
`get_findings` reads it.

`run_agent_on_pr` triggers a paid LLM call — don't add it to auto-allow.

## Architecture

The adapter ↔ business-logic boundary is the server's HTTP API. The only compile-time dependency into
the server tree is `@devdigest/shared` (contracts only), aliased in `tsconfig.json` / `vitest.config.ts`
together with `zod`, so shared schemas and the SDK use one zod instance.

```mermaid
flowchart LR
  CC["Claude Code / MCP Inspector"] -->|"stdio JSON-RPC"| EDGE
  subgraph MCPS["mcp-server/ (tsx, no build)"]
    EDGE["edge: index.ts · server.ts<br/>McpServer · instructions"]
    APP["app: tools/*.ts<br/>one use case per tool"]
    DOM["domain: resolve · findings · errors · schemas<br/>ports.ts (DevDigestApi)"]
    INFRA["infra: http-api.ts · config.ts<br/>9-route allowlist · loopback guard"]
    EDGE --> APP --> DOM
    INFRA -. implements port .-> DOM
    EDGE -->|wires| INFRA
  end
  SHARED["@devdigest/shared<br/>(server/src/vendor/shared)"]
  DOM --> SHARED
  INFRA -->|"HTTP 127.0.0.1:3001"| API["DevDigest API<br/>(routes → services → repositories)"]
```

### Permissions enforced in code

- HTTP allowlist (`src/infra/http-api.ts`): `GET /agents`, `GET /repos`, `GET /repos/:id/pulls`,
  `GET /pulls/:id`, `POST /pulls/:id/review` (body exactly `{agentId}`, never `{all:true}`),
  `GET /pulls/:id/runs`, `GET /pulls/:id/reviews`, `GET /repos/:id/conventions`, `GET /pulls/:id/blast`. Ids are uuid-checked.
- No `Origin` header (the server's DNS-rebinding guard treats it as a non-browser client).
- Disabled agents are refused before any POST.
- `system_prompt` and convention snippets never leave the server; finding/summary text is clipped and
  stripped of control/ANSI characters and is described to the model as data.
- Run status comes from `GET /pulls/:id/runs`, not `/runs/:id/trace` (a trace has no status or findings,
  exists for failed runs too and is not workspace-scoped).

## Tests

`npm test` — hermetic vitest suites (fake `fetch`, fake clock, in-memory MCP client, one stdio spawn
against a closed port); `npm run typecheck`. CI: [`.github/workflows/mcp-server.yml`](../.github/workflows/mcp-server.yml),
which deliberately does not install `server/`.
