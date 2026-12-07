# mcp-server — `@devdigest/mcp-server`

A local **stdio MCP server** that lets an MCP client (Claude Code, MCP Inspector) review a pull request
with a configured DevDigest agent and get DevDigest's real, grounded findings — not model guesses.

It is a **thin wrapper over the DevDigest HTTP API** (`127.0.0.1:3001`): no database access, no server
code imported — not even `@devdigest/shared`; the package builds and runs on its own. Validation, workspace scoping and every business rule stay in the server. Behaviour and
acceptance criteria: [`specs/m4-mcp.md`](specs/m4-mcp.md). Plan: [`../docs/plans/2026-12-06-m4-devdigest-mcp.md`](../docs/plans/2026-12-06-m4-devdigest-mcp.md).

## Tools

| Tool | What it does | Writes? |
|---|---|---|
| `list_agents` | Reviewer agents configured in DevDigest — the source of a valid `agent` id | no |
| `run_agent_on_pr(repo, pr, agent)` | Starts a review, waits (≤ ~120 s by default) and returns **one review** object | **yes — the only one** |
| `get_findings(repo, pr, run_id?, agent?, all_runs?)` | `reviews[]`: the latest review of each agent (every run with `all_runs: true`) | no |
| `get_conventions(repo)` | Coding conventions extracted and accepted in DevDigest (M2 / L02) | no |
| `get_blast_radius(repo, pr)` | PR impact map from the precomputed code index: changed symbols, callers (`file:line`), endpoints and cron jobs — the same map as the studio's Overview tab | no |

Typical flow for *"Review PR #3 with Security Reviewer, any critical findings?"*:
`list_agents` → `run_agent_on_pr` → (optionally) `get_findings` with `min_severity: "CRITICAL"`.

### Review contract

A review is the same object in both tools — `run_agent_on_pr` returns it at the top level (plus `repo`, `pr`,
`next_step?`), `get_findings` returns `{ repo, pr, reviews: [review…], total_findings, all_runs, truncated, next_step? }`:

```json
{
  "review_id": "…", "run_id": "…", "agent_id": "…", "agent_name": "Security Reviewer",
  "status": "done", "verdict": "request_changes", "summary": "…", "score": 76,
  "model": "openai/gpt-5-nano", "created_at": "2026-10-11T12:10:05.311Z",
  "total_findings": 4, "counts": { "critical": 0, "warning": 3, "suggestion": 1 },
  "findings": [
    { "severity": "WARNING", "category": "bug", "title": "…", "file": "lib/x.ts",
      "start_line": 23, "end_line": 25, "rationale": "…", "suggestion": "…", "state": "open" }
  ],
  "truncated": false, "out_of_scope_dropped": 0, "duration_ms": 41000, "cost_usd": 0.004
}
```

`total_findings` and `counts` cover the whole review; `findings` is filtered by `min_severity`, sorted
CRITICAL → SUGGESTION and limited by `limit` (per review). A still-running run is a review with
`status: "running"` and `verdict: null`. Schemas: `src/domain/schemas.ts` (`ReviewOutput`).

### Design rules

- **Result, not operation** — `run_agent_on_pr` creates the run, waits and returns findings in one call.
  On timeout it returns `status: "running"` + `run_id`, and `get_findings` reads it later.
- **Flat arguments** — `repo` (`"owner/name"`, or the repo id from the studio URL `/repos/<id>/…`), `pr` (number),
  `agent` (id) are separate scalars. String arguments are trimmed.
- **Concise structured output** — `structuredContent` with only the needed fields; the whole result stays
  < 36 000 chars (≤ 10 reviews; when needed the lowest-severity findings are dropped and the review is marked
  `truncated`, while verdict, summary, score and counts always stay).
- **Errors lead on** — every error is `isError: true` with `… Next step: <tool or action>`.
  Out-of-range numeric options are clamped, not rejected.
- **No list duplicates** — there is no `list_repos` / `list_prs`: `gh pr list` already returns PRs with auth
  at zero MCP tokens. `list_agents` exists because only DevDigest knows the agent configuration.

## Run

The DevDigest API must be running: `./scripts/dev.sh --no-client` from the repo root.

```sh
cd mcp-server
npm install
npm run inspect     # MCP Inspector against the stdio server (from source, via tsx)
npm run build       # tsc → dist/, standalone: no server/ needed
npm start           # node dist/index.js
```

`DEVDIGEST_API_URL` (default `http://127.0.0.1:3001`) accepts only loopback `http` URLs; anything else
exits with code 1 before the server starts.

## Connect to Claude Code

The repo root has a committed [`.mcp.json`](../.mcp.json) with the `devdigest` server, so it works out of
the box: `cd mcp-server && npm install` once, start the API, run `claude` **from the repo root** and approve
the project server when Claude Code asks (or later in `/mcp`). The entry runs the source through the
package's tsx binary with paths relative to the repo root — no build and no absolute paths.

Don't launch it via `npm start` / `npm run …` in an MCP config: npm may print a banner to stdout, which breaks
the JSON-RPC stream. Personal servers (e.g. an IDE MCP) belong in local scope
(`claude mcp add --scope local …`), not in the shared `.mcp.json`.

A review can take minutes. Give Claude Code a tool timeout above the default wait
(`MCP_TOOL_TIMEOUT` ≥ `240000` ms) in `.claude/settings.local.json` → `env`, or `export` it before `claude`.
An `env` entry in `.mcp.json` / `claude mcp add -e` most likely reaches only the MCP server process, not
Claude Code (to be verified). Without it nothing is lost: a cut-off call still leaves the run, and
`get_findings` reads it.

`run_agent_on_pr` triggers a paid LLM call — don't add it to auto-allow.

## Architecture

The adapter ↔ business-logic boundary is the server's HTTP API, and it is the only one: there is no
compile-time dependency on the server tree. The API responses the tools read are described by the package's
own zod schemas in `src/contracts/api.ts` (only the fields used; unknown fields are stripped, so new server
fields never break it). If the API drops or renames a field, `safeParse` fails and the tool returns
`bad_api_response` with a next step instead of a wrong answer. The wire format's source of truth stays
`server/src/vendor/shared/contracts/*` — update `src/contracts/api.ts` when a route the MCP uses changes.

```mermaid
flowchart LR
  CC["Claude Code / MCP Inspector"] -->|"stdio JSON-RPC"| EDGE
  subgraph MCPS["mcp-server/ (standalone: tsx or dist/)"]
    EDGE["edge: index.ts · server.ts<br/>McpServer · instructions"]
    APP["app: tools/*.ts<br/>one use case per tool"]
    DOM["domain: resolve · findings · errors · schemas<br/>ports.ts (DevDigestApi)"]
    CONTRACTS["contracts/api.ts<br/>own zod schemas of the API responses"]
    DOM --> CONTRACTS
    INFRA["infra: http-api.ts · config.ts<br/>9-route allowlist · loopback guard"]
    EDGE --> APP --> DOM
    INFRA -. implements port .-> DOM
    EDGE -->|wires| INFRA
  end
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
against a closed port); `npm run typecheck`; `npm run build`. CI: [`.github/workflows/mcp-server.yml`](../.github/workflows/mcp-server.yml)
checks out and installs only this package; `test/boundaries.test.ts` fails on any import of, or path into, `server/`.
