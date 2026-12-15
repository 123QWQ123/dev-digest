# DevDigest

Local-first AI PR review. Starter scope: add repo → import PR → agent review → grounded findings.
Roadmap milestones M1–M8 (README.md) add features back one by one.

5 independent packages — NO workspace, each has its own lockfile. Run commands inside the package.

## Stack
Node ≥22 · TypeScript · Zod 3 · Postgres 16 + pgvector (the only thing in Docker)
- server: Fastify 5 + Drizzle ORM (pnpm)
- client: Next.js 15 + React 19 + TanStack Query (pnpm)
- reviewer-core: pure TS review engine (npm)
- e2e: agent-browser flows (npm)
- mcp-server: local stdio MCP server over the API (npm, tsx, @modelcontextprotocol/sdk)

## Map
| Path | What |
|---|---|
| server/ | API :3001, DB, jobs, repo-intel indexer |
| client/ | Web studio :3000 |
| reviewer-core/ | diff → prompt → LLM → grounded findings |
| e2e/ | deterministic browser flows |
| mcp-server/ | devdigest MCP (stdio) — thin wrapper over the local API for Claude Code |
| evals/ | harness evals (pnpm): skills, subagents, workflow tier (CLAUDE.md); CI: .github/workflows/evals.yml |
| scripts/ | dev.sh (full stack), e2e.sh (hermetic e2e), agent-check.sh (compact package checks) |
| docs/agent-prompts/ | built-in agent system prompts |
| specs/ | SDD feature specs (spec-creator → approved → implementation-planner) |

## Commands
- Full stack from zero: `./scripts/dev.sh` (flags: --no-seed --no-client --db-only)
- Per package: `typecheck` · `test` (pnpm in server/client, npm in reviewer-core/e2e/mcp-server)
- Compact checks for agents: `./scripts/agent-check.sh <pkg> [check|full|test|typecheck|lint|arch]`
  (one line per green step; server unit lane without Docker; `test related <files>`, `test -t "AC-n"`)
- Harness evals (`cd evals`): `pnpm eval:quality` (no model) · `pnpm eval:skills|eval:agents|eval:workflow` ·
  one suite `pnpm vitest run skills/<name>` / `agents/<name>` · measure an edit:
  `pnpm eval:repeat <suite> -n 5 --label baseline` → edit → `--label candidate` → `pnpm eval:delta baseline candidate`
- Product eval pipeline (no model): `cd server && pnpm verify:l06`

## Cross-package gotchas
- `@devdigest/shared` is COPIED: server/src/vendor/shared (canonical) AND client/src/vendor/shared
  (tsconfig path alias, not a package). Edit the server copy, then `./scripts/check-shared.sh --fix`;
  CI (client.yml) fails if the copies differ.
- reviewer-core is consumed by server as TS source via path alias; it never emits JS.
- mcp-server is standalone: it never imports `@devdigest/shared` or the DB — HTTP API only, with its own
  schemas of the responses it reads (`mcp-server/src/contracts/api.ts`). Changing a route it uses → update those.
  Root `.mcp.json` (committed) registers it for Claude Code; personal MCP servers go in local scope.
- DB schema already holds tables for the whole roadmap; empty tables are intentional.
- API has no auth by design (local-only). Never expose it beyond 127.0.0.1.
- Never `docker compose down -v` — deletes the dev DB volume with all imported data.

## Harness evals rule
Changed `.claude/skills/<name>/**` → run `evals/skills/<name>`; changed `.claude/agents/<name>.md` → run
`evals/agents/<name>`; changed `CLAUDE.md` (a symlink: edits land in `AGENTS.md`) → run `pnpm eval:workflow`. Run them before pushing and say the result;
for a prompt/rule edit you want to measure, use the repeat → delta loop. No `*.eval.ts` for that artifact → say so
(CI prints `SKIP <name> (no evals)`). CI (`evals.yml`) runs the same mapping on every PR (OpenRouter, Haiku 5.5).

## Use when
- Stack, roadmap, system architecture, how to run → read `README.md`
- Working inside a package → read that package's AGENTS.md: `server/AGENTS.md`, `client/AGENTS.md`,
  `reviewer-core/AGENTS.md`, `e2e/AGENTS.md`, `mcp-server/AGENTS.md`
- Touching the review pipeline (prompt, LLM, grounding) → read `reviewer-core/README.md`
- Adding or changing an API route / contract → read `server/README.md` (sections "API map", "Request & DI flow")
- Implementing a feature → read its spec in `specs/` (SDD, written by `spec-creator`); older features: `<pkg>/specs/`
  (e2e: `e2e/docs/specs/`)
- Adding or changing tests, CI → read `TESTING.md`
- Agent prompt templates, model choice → read `docs/agent-prompts/`
- Delegating to project subagents (brainstorm, spec, plan, implement, tests, architecture review, plan verification,
  docs, insights curation) → read `.claude/agents/README.md`. Features follow SDD: spec-creator → approved spec →
  implementation-planner (both run manually) → `/run-plan <plan>` in a new chat: implementer (AC tests
  spec-first) → architecture-reviewer + /code-review → fix rounds → plan-verifier (last) → /pr-self-review

## Session protocol (mandatory)
- START: before any work, read the INSIGHTS.md of the module you'll work in: `client/`, `server/`
  (incl. repo-intel), `reviewer-core/`, `e2e/`, `mcp-server/`. Treat it as high-confidence guidance.
- END: invoke the `engineering-insights` skill. Write ONLY if there is something substantive AND it is not
  already recorded (check the file first). Nothing substantive or already there → write nothing.
  But if something substantive was learned, recording it is not optional.
- BEFORE PR: the user runs `/pr-self-review` by hand (the skill has `disable-model-invocation`, so the agent
  never starts it, e.g. on every push). A hook blocks `gh pr create`, not `git push`, until the verdict is
  PASS for exactly the branch content. When it blocks, ask the user to run `/pr-self-review`. Never bypass it
  (`PR_SELF_REVIEW_SKIP=1`) unless the user explicitly asks.
