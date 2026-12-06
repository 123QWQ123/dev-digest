# M4 — devdigest-mcp (local MCP server)

## Goal
Let an MCP client (Claude Code) review a PR with a configured DevDigest agent and get DevDigest's real,
grounded findings — not model guesses — plus the repo's accepted conventions, via a local stdio server.

## Design principles
- Result, not operation: run_agent_on_pr(repo, pr, agent) creates the run, waits, returns the findings.
- Flat arguments: repo ("owner/name", or the DevDigest repo id; trimmed), pr (number), agent (id from list_agents) as separate scalars.
- Concise structured response: {verdict, findings[]} with only the needed fields; never a raw dump.
- Errors lead on: every error names the next tool or action.
- No list duplicates: no list_repos / list_prs — `gh pr list` already returns PRs with auth at zero MCP
  tokens; one tool per endpoint is an anti-pattern. list_agents stays: only DevDigest knows agent config.

## Tools
| Tool | Purpose | Access |
|---|---|---|
| list_agents | configured reviewer agents; source of valid agent ids | read |
| run_agent_on_pr | run review, wait (≤ ~120 s), return ready findings | the only write tool |
| get_findings | concise verdict of an already finished run (repo, pr, run_id?, agent?) | read |
| get_conventions | repo conventions from L02 (accepted by default) | read |
| get_blast_radius | PR impact map (symbols, callers file:line, endpoints, crons) from the precomputed index | read |

## Data access
Thin stdio wrapper over the local HTTP API (127.0.0.1:3001), reusing its validation and workspace scoping;
the API must be running. Polls GET /pulls/:id/runs (RunSummary.status/error) and reads findings from
GET /pulls/:id/reviews filtered by run_id. Not /runs/:id/trace: the trace has no status or findings, exists
for failed runs too, and is not workspace-scoped. No server changes. Contracts come from @devdigest/shared
via a tsconfig path alias; run with tsx, no build.

## Behaviour
- stdout = JSON-RPC only; logs to stderr. DEVDIGEST_API_URL default http://127.0.0.1:3001, loopback http only.
- instructions: "DevDigest is the local AI pull-request reviewer for repositories imported into it. Use its
  tools to run a configured reviewer agent on a PR and get its grounded findings (list_agents →
  run_agent_on_pr; get_findings re-reads a finished run), or to read a repo's accepted coding conventions."
- run_agent_on_pr: resolve → refresh PR detail → POST /pulls/:id/review {agentId} → poll every ~2 s up to
  wait_seconds (default 120, max 300) with progress → done: {run_id, status, verdict, score, summary, counts,
  findings[]}; failed/cancelled: isError + next step; timeout: {status:"running", run_id} + call get_findings.
- get_findings: run_id, else latest done run (optionally of `agent`); min_severity, limit ≤ 50 (≤ 20 full),
  detail concise|full.
- get_conventions: accepted only by default; include_candidates; no snippets.
- get_blast_radius(repo, pr): resolve → refresh PR detail → GET /pulls/:id/blast → the same map as the studio
  (same route, no recomputation, no caps below the server's `max_callers_per_symbol`): {repo, pr, summary, degraded,
  reason, stats, indexed_sha, limits, changed_symbols, downstream[], next_step?}. Only a guard on size (≤50 groups,
  ≤100 symbols, < 36 000 chars) sets `truncated` + `next_step`. `next_step` depends on the reason (partial /
  no_data / index_failed / flag_off). Unknown PR → isError + next step. readOnlyHint.

## Permissions
Allowlist: GET /agents, GET /repos, GET /repos/:id/pulls, GET /pulls/:id, POST /pulls/:id/review
(body exactly {agentId}), GET /pulls/:id/runs, GET /pulls/:id/reviews, GET /repos/:id/conventions, GET /pulls/:id/blast (9 routes).
Disabled agents refused. No DB access; only @devdigest/shared contracts are imported from the server tree.

## Connect
```
claude mcp add devdigest --scope local -- <abs>/mcp-server/node_modules/.bin/tsx \
  --tsconfig <abs>/mcp-server/tsconfig.json <abs>/mcp-server/src/index.ts
```
MCP_TOOL_TIMEOUT ≥ 240000 in .claude/settings.local.json env or the shell (VERIFY: not .mcp.json env).

## Acceptance criteria
- tools/list = the 5 tools; flat scalar inputs; read tools readOnlyHint:true; run_agent_on_pr false.
- instructions ≤ 2 sentences; agent descriptions point to list_agents.
- "Review PR #3 with Security Reviewer, any critical findings?" → list_agents → run_agent_on_pr; returned
  CRITICAL findings equal the studio's PR page for that run.
- Every error text contains "Next step:". Worst-case output < 36 000 chars.
- One zod instance at runtime; works without server/node_modules installed.

## Open questions
- Where MCP_TOOL_TIMEOUT takes effect (settings env vs .mcp.json env).
- Committed .mcp.json example vs local-scope only.
- Whether the model sees both content text and structuredContent.
