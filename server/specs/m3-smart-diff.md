# M3 — Smart Diff (server)

## Goal
Group a PR's changed files by role so reviewers read business logic first, and mark which files/lines the latest
review round flagged — without any model call.

## Scope / Non-goals
- In: `smart-diff` module, `GET /pulls/:id/smart-diff` → `SmartDiffResponse`; pure `classifyFile(path)`; `SmartDiffRole`
  widened to `core | tests | wiring | docs | boilerplate`.
- Out: `pseudocode_summary` (left unset), real split suggestions, using the classifier as a prompt pre-filter (L08),
  DB changes.

## Behaviour
- Source data: persisted `pr_files` (no GitHub refresh, no LLM) + findings of the **latest round** = the newest
  `kind='review'` review per agent (`latestReviewPerAgent`; reviews whose agent was deleted share one bucket).
- `groups`: always 5, in display order core → tests → wiring → docs → boilerplate; an empty group is `files: []`.
  Files keep their stored order inside a group.
- `finding_lines`: unique ascending `start_line` of the round's findings on that exact path, **excluding dismissed**
  ones. Findings on paths not in the PR are ignored.
- `split_suggestion`: `{ too_big: false, total_lines: Σ(additions + deletions), proposed_splits: [] }`.
- Errors: unknown PR / other workspace → 404; non-uuid id → 422.

## Classification rules
Path is normalised (`\` → `/`, leading `./` and `/` stripped) and matched case-insensitively. Rules are tried in
this order; the first match wins; no match → `core`. Rules and display order live in ONE file:
`src/modules/smart-diff/constants.ts`.

| Order | Role | Matches |
|---|---|---|
| 1 | boilerplate | `*.lock`, `pnpm-lock.yaml`, `package-lock.json`, `yarn.lock` (any depth); `dist/**`, `build/**` (from repo root); `**/__snapshots__/**`; `*.snap`; `*.generated.*`; `*.min.js` |
| 2 | tests | `**/*.test.ts`, `**/*.test.tsx`, `**/*.it.test.ts`, `**/*.spec.ts`; dirs `**/test/**`, `**/tests/**`, `**/__tests__/**` (any depth); `e2e/**` (from repo root) |
| 3 | wiring | basename `index.ts` / `index.js` (barrels); `*.config.*`; `tsconfig*.json`; `.eslintrc*`; `.env*`; `docker-compose*.yml`; `.github/**`, `.claude/**` (from repo root) |
| 4 | docs | `**/*.md`; `docs/**` (from repo root); basename `README*`, `CHANGELOG*`, `LICENSE` |
| — | core | everything else |

This is STRICTLY the course starter list (user decision): no extra patterns. Anything else (e.g. `package.json`,
`scripts/**`, `Dockerfile`) is core.

Pinned decisions (unit table): `src/__tests__/__snapshots__/x.snap` → boilerplate; `.claude/skills/security/SKILL.md`
→ wiring; `e2e/README.md` → tests; `pnpm-lock.yaml` → boilerplate; `src/index.ts` → wiring; `vitest.config.ts` →
wiring; `docs/a.md` → docs; `server/specs/x.md` → docs; `src/foo.ts` → core.

## API
| Route | Response |
|---|---|
| `GET /pulls/:id/smart-diff` | `SmartDiffResponse` = `SmartDiff` + `round_review_ids` (the latest round's review ids, newest-first; ties broken by id). The server is the only owner of the latest-round rule; the client picks cards by these ids. Validated by the route response schema |

## Architecture
`constants.ts` + `domain/classify.ts` + `domain/build.ts` are pure (domain ring); `index.ts` exports only them, so the
classifier is importable with no HTTP/DB. Repository → service (applies `latestReviewPerAgent` from `pulls/index.ts`)
→ compose → route.

## Acceptance criteria
- 5 groups in order for any PR, before and after reviews; lock file in boilerplate.
- `finding_lines` reflects only the newest review per agent, excludes dismissed findings and `summary` reviews.
- Response passes `SmartDiff.parse`; no LLM call (asserted in `smart-diff.it.test.ts`).
- Classifier table incl. the 3 contested cases passes.

## Open questions
- `index.ts` → wiring is a heuristic; revisit if real code in `index.ts` gets buried.
