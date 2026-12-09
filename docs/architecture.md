# Architecture invariants

Rules every pull request must keep. Reviewers: a violation of any rule below is a defect, cite this
document (`docs/architecture.md`) and the rule number.

## Rule 1 — Routes never touch the database directly

HTTP route files (`server/src/modules/*/routes.ts`) must NOT import from `server/src/db/`
(`db/client`, `db/schema`, any table) and must NOT import `drizzle-orm`, and must not use
`app.container.db`.

A route only validates input, resolves the request context and calls its module's service
(`createXService` from `./compose.js`). Every query lives in the module's `repository.ts`.

Why: the onion layering keeps SQL in one place per module, so tenancy filters (`workspace_id`),
transactions and tests stay in the repository. A query in a route bypasses the workspace scoping and
cannot be tested without HTTP.

## Rule 2 — Services do not receive the database handle

Services get their repository as a constructor argument (`new XService(deps, repo)`, built in
`compose.ts`), never `container.db`.
