# Development Plan: M3 Smart Diff — role-grouped Files changed with review findings on the diff

- Status: DONE               <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 1
- Date: 2026-12-03
- Modules: server | client

Source of truth for user decisions: the approved high-level plan
`~/.claude/plans/pasted-content-id-e622-smart-functional-glade-of-377705e2-55e5-4463-87c1-240aa4dd4370.md`.
These decisions are fixed and this plan does not reopen them: server-side classification via `GET /pulls/:id/smart-diff`;
findings come from the latest round (`latestReviewPerAgent`, `kind:'review'` only); a dismissed finding is muted
with no dot and no count; `e2e/README.md` → tests; all 5 groups are always returned, in a fixed order; finding
cards are visible by default and hidden by the Show/Hide comments toggle; split_suggestion is minimal; no LLM call.

## 1. Goal & done criteria

The **Files changed** tab gets **Smart order** (the default). Files are grouped by role in the order
core → tests → wiring → docs → boilerplate. The docs and boilerplate groups start collapsed. Results of the latest
review round appear on the diff in three places: the group header shows `● N` (N = files with findings), a file
shows a dot next to its path, and a finding card sits under the cited line, with a severity stripe and a label.
**Original order** restores GitHub's flat list. Viewing it never calls a model, and grouping works before the
first review.

Course acceptance criteria → tasks → tests:

| # | Criterion | Tasks | Test |
|---|---|---|---|
| P1.1 | 5 groups in order, each with role label + file count; empty group shows "0 files" | T2, T4, T10 | `smart-diff-build.test.ts` (5 groups, fixed order), `DiffViewer.test.tsx` "renders 5 groups in order incl. empty" |
| P1.2 | Lock file → boilerplate | T2, T10 | classifier table row `pnpm-lock.yaml`; `DiffViewer.test.tsx` lock file under Boilerplate |
| P1.3 | docs + boilerplate start collapsed | T10 | `DiffViewer.test.tsx` "docs/boilerplate collapsed" |
| P1.4 | After Run review the header shows `● N`, N = FILES with findings | T2, T6, T10 | `smart-diff-build.test.ts` (2 findings in 1 file → 1 file), `DiffViewer.test.tsx` "● counts files not findings" |
| P1.5 | File dot without a number, separate from the GitHub comment counter | T9 | `DiffViewer.test.tsx` "dot on file with findings, none on clean file, comment counter separate" |
| P1.6 | In an expanded file the finding sits under the right line (severity, title, rationale) | T9 | `DiffViewer.test.tsx` "card under line N" |
| P1.7 | The Original order toggle restores GitHub order | T11 | `DiffTab.test.tsx` "Original order = GitHub order" |
| P2.1 | Patterns + role order in ONE constants file; unit table path → role incl. the 3 contested cases | T2 | `smart-diff-classify.test.ts` (`it.each`) |
| P2.2 | Route response validates against the SmartDiff contract | T4 | route `response: { 200: SmartDiffResponse }` + `smart-diff.it.test.ts` `SmartDiff.parse(body)` |
| P2.3 | Enum extended in both copies of brief.ts | T1 | `./scripts/check-shared.sh`; `contracts.test.ts` |
| P2.4 | No new model call | T4 | `smart-diff.it.test.ts` asserts `llm.calls` is empty; the service has no LLM dependency |
| P2.5 | Coloured left stripe + right label (CRITICAL→blocker, WARNING→warning, SUGGESTION→suggestion) | T7, T9 | `findings.test.ts` (`topSeverity`), `DiffViewer.test.tsx` label text |
| P2.6 | Accept / Dismiss work | T9, T11 | `DiffTab.test.tsx` Accept → `mutate({findingId, action:'accept', prId})`; `reviews.test.tsx` checks that action invalidates smart-diff |
| P2.7 | A finding whose line is not in the patch → separate block at the end of the file | T8, T9 | `findings.test.ts` `partitionFindings`; `DiffViewer.test.tsx` unanchored block |
| P2.8 | Finding comments are hidden by the same toggle as GitHub comments | T11 | `DiffTab.test.tsx` "Hide comments hides cards + unanchored block, keeps stripe/label" |
| P3.1 | Sticky group header | T10 | style assertion `position: sticky` on group header (`DiffViewer.test.tsx`) + manual check |
| P3.2 | A finding comment collapses to one line (reuses the FindingCard collapse) | T5, T9 | `DiffViewer.test.tsx` click the card header → rationale gone |
| P3.3 | Empty state "review not run yet" replaces zero counters | T11 | `DiffTab.test.tsx` no reviews → caption, no `●` |
| P3.4 | Counters update after Run review without a page reload | T6 | `reviews.test.tsx` `useInvalidateOnRunsSettled`: live 1 → 0 invalidates `reviews` + `pr-smart-diff` |
| P3.5 | All labels come from `messages/en/prReview.json` → `smartDiff` | T7 | each RTL test renders with the real messages file; no literal strings in new JSX (review) |
| Arch | `classifyFile(path)` is pure and importable with no HTTP or DB | T2 | `smart-diff/index.ts` exports only the domain; the unit test imports it with no DB; `pnpm arch:check` (domain purity) |

Done when:
- [ ] All rows above have passing tests.
- [ ] server: `pnpm typecheck && pnpm test && pnpm arch:check` are green, with no baseline growth.
- [ ] client: `pnpm typecheck && pnpm test && pnpm lint && pnpm arch:check` are green.
- [ ] `./scripts/check-shared.sh` is green.
- [ ] Specs `server/specs/m3-smart-diff.md` and `client/specs/m3-smart-diff.md` exist. READMEs are updated.
- [ ] Manual check: `curl 127.0.0.1:3001/pulls/<id>/smart-diff` works before any review and logs no LLM call. The UI on the test PR satisfies every P1 item.

## 2. Scope

- In scope:
  - Additive contract change: `SmartDiffRole` gets `tests` and `docs`.
  - New server module `smart-diff` (pure classifier + builder, repository, service, route).
  - `pulls/index.ts` exports `latestReviewPerAgent`.
  - Client: hook + query key + invalidation, `FindingCard` promoted to `src/components/findings/`.
  - diff-viewer grouping, dots, line stripe/label, inline finding cards, unanchored block.
  - DiffTab toolbar (Smart/Original, summary, Show/Hide comments, empty state).
  - i18n keys, specs, READMEs.
- Out of scope:
  - LLM pseudocode summaries (`pseudocode_summary` stays unset).
  - Real split suggestions (`too_big` is always false, `proposed_splits: []`).
  - The large-PR banner (existing `largeTitle`/`largeBody` keys stay unused).
  - Using `classifyFile` as a prompt pre-filter (L08).
  - Changes to the Agent runs / Findings tab behaviour.
  - New e2e flow.
  - DB migrations.
  - Any change to the GitHub comment posting flow.

## 3. Context read

| Source | Key constraint / fact |
|---|---|
| `~/.claude/plans/…-377705e2-….md` | User decisions (see header). Module layout `smart-diff/{constants,domain/classify,domain/build,repository,service,compose,index,routes}.ts`. Client hook/keys/FindingCard move. Toggle default = shown. |
| `CLAUDE.md` | Shared contracts are COPIED: edit the server copy, then `./scripts/check-shared.sh --fix`. 4 independent packages. API has no auth and is bound to 127.0.0.1. |
| `server/INSIGHTS.md` (Codebase Patterns, 2026-11-27) | Modules are route → `compose.ts` → service → repository. Cross-module reuse goes only through `<m>/index.ts`. Arch baseline is `[]`: fix violations, never baseline them. |
| `server/INSIGHTS.md` (2026-11-27) | Services never get `db`. The repo is built in `compose.ts`. Tests pass a stub repo. |
| `server/INSIGHTS.md` (2026-11-27) | Grep `vendor/shared/contracts/` before inventing a contract. `SmartDiff`/`SmartDiffResponse` already exist. |
| `server/INSIGHTS.md` (2026-12-03) | Hermetic `*.it` tests mock every LLM provider id (`openai`, `openrouter`, `anthropic`). |
| `server/INSIGHTS.md` (2026-11-28) | Don't run prettier on server files. Format by hand (100 cols). |
| `server/AGENTS.md` | New module → import + entry in `modules/index.ts`. Route input via zod on the route. DB-backed tests must be `*.it.test.ts`. |
| `server/src/vendor/shared/contracts/brief.ts:81` | `SmartDiffRole = z.enum(['core','wiring','boilerplate'])`. `SmartDiffFile{path,pseudocode_summary?,additions,deletions,finding_lines}`, `SmartDiffGroup{role,files}`, `SmartDiff{groups,split_suggestion{too_big,total_lines,proposed_splits}}` (`:84-113`). |
| `server/src/vendor/shared/contracts/review-api.ts:107` | `SmartDiffResponse = SmartDiff`. |
| `server/test/contracts.test.ts:119` | Existing `SmartDiff.parse` case with role `core` (still valid after widening). |
| `server/src/modules/pulls/status.ts:84-109` | `ReviewRoundRow{id,prId,agentId}`. `latestReviewPerAgent(rows newest-first)` → `Map<prId, reviewIds[]>`. Null agent = one bucket. |
| `server/src/modules/pulls/index.ts:1-3` | Today it exports only `createPullsService` and `PullsService`. |
| `server/src/modules/pulls/repository.ts:104-111` | `listReviewScores`: `kind='review'` rows, `orderBy(desc(createdAt))`. This is the query pattern to copy. |
| `server/src/modules/pulls/repository.ts:191-196` | `pr_files` are read with no `orderBy`. No position column exists (`db/schema/pulls.ts:36-45`). |
| `server/src/modules/pulls/service.ts:170-181` | `getDetail` refreshes `pr_files` from GitHub (replace in a tx), else serves the persisted files. |
| `server/src/db/schema/reviews.ts:10-51` | `reviews.kind ∈ {summary,review}`. `findings.file/startLine/dismissedAt/reviewId`. |
| `server/src/modules/intent/{routes,compose,index}.ts` | Module pattern: `withTypeProvider<ZodTypeProvider>()`, `schema:{params:IdParams,response:{200:…}}`, `getContext(app.container, req)`, compose builds `new XService(deps, new XRepository(container.db))`. |
| `server/src/modules/_shared/schemas.ts:11` | `IdParams = z.object({ id: z.string().uuid() })`. |
| `server/src/modules/index.ts:13,28-41` | Static module registry. |
| `server/.dependency-cruiser.cjs:15-90` | DOMAIN = `domain(.ts\|/)`, `ports.ts`, `constants.ts` (no IO libs, no service/repository/routes imports). Cross-module imports only via `index\|types\|ports`. Routes may not import repository/db/adapters. |
| `server/src/app.ts:110` | Global rate limit: 120/min. Enough for a cheap GET. |
| `server/test/intent.it.test.ts:40-86` | IT pattern: `startPg`, `seed`, insert repo/PR, `buildApp({config, db, overrides:{llm:{openai,openrouter,anthropic}}})`, `llm.calls`. |
| `server/README.md:60-104` | Mermaid API map + per-module route tables (intent example). |
| `TESTING.md:80-95` | `*.it.test.ts` naming. Hermetic by default. |
| `client/INSIGHTS.md` (2026-11-27) | Query keys live only in `lib/hooks/keys.ts` (pinned by `keys.test.ts`). Pages never call `useQueryClient`; invalidation lives in a hook. |
| `client/INSIGHTS.md` (2026-11-27) | Client code may only `import type` from `@devdigest/shared`. Mirror values locally. |
| `client/INSIGHTS.md` (2026-11-28) | A component needed by two routes moves to `src/components/` (arch:check forbids cross-route imports). |
| `client/INSIGHTS.md` (2026-11-25) | Vitest can't filter by `[repoId]` paths. Filter by file name. |
| `client/INSIGHTS.md` (2026-11-25) | After adding message keys under `next dev`, do a full reload. |
| `client/INSIGHTS.md` (2026-11-25) | Use per-side border longhands when one side toggles. |
| `client/INSIGHTS.md` (2026-11-25) | `scrollIntoView?.()` in jsdom. |
| `client/INSIGHTS.md` (2026-11-27) | `user-event` installed: use `userEvent.setup()`. A `vi.mock` path must match the import specifier exactly. |
| `client/AGENTS.md` | Data access goes hook → `apiFetch`. Strings go in `messages/`. Prefer `@devdigest/ui` primitives. |
| `client/.dependency-cruiser.cjs:14-54` | `fe-shared-not-to-app` (components/lib ↛ app), `fe-lib-not-to-components`, `fe-no-cross-route-components`, `fe-api-client-only-via-hooks`. |
| `client/eslint.config.mjs:22-44` | No `export *`. No `../../../` imports (tests exempt). |
| `client/src/app/repos/[repoId]/pulls/[number]/_components/DiffTab/DiffTab.tsx:18-63` | Comments toggle defaults to hidden (`useState(false)`). The button shows only when comments > 0. Hard-coded "Files changed · N files" / "Show/Hide comments". |
| `client/src/components/diff-viewer/DiffViewer/DiffViewer.tsx:14-32` | Flat `files.map(FileCard)`. Empty → `shell.diffViewer.noChangedFiles`. |
| `client/src/components/diff-viewer/FileCard/FileCard.tsx:33-95` | `open` init by `AUTO_EXPAND_MAX_LINES`. `partitionThreads` on rendered keys. `MessageSquare` comment count. `OutdatedComments` shown when `showComments`. |
| `client/src/components/diff-viewer/comments.ts:34-106` | `lineKey(side,line)`, `keysForLine(ln)` (RIGHT for add/ctx newNo), `partitionThreads`. |
| `client/src/components/diff-viewer/CodeLine/CodeLine.tsx:12-84` | Row = gutter/sign/text. Threads render under the row when `commenting.showComments`. |
| `client/src/components/diff-viewer/OutdatedComments/OutdatedComments.tsx` | Footer-block pattern (`cs.outdatedWrap`, `cs.outdatedTitle`). |
| `client/src/components/diff-viewer/constants.ts:4` | `AUTO_EXPAND_MAX_LINES = 200`. |
| `client/src/app/…/_components/FindingCard/*` | Props `f, focused, defaultExpanded, onAction, pending, repoFullName, headSha, revealNonce`. Header click toggles `expanded` (collapse). Muted when accepted or dismissed. `lineLabel` in `helpers.ts`. |
| `git grep FindingCard\|lineLabel` | Consumers are `FindingsPanel.tsx:9` (`../FindingCard`) and `RunHistory/SeverityCountPopover.tsx:7` (`../FindingCard/helpers`). RunTraceDrawer has its own `SEV_COLOR` and does not import FindingCard. |
| `client/src/app/…/[number]/page.tsx:46-173` | `usePrReviews` and `usePrActiveRuns` → `liveRunIds`. `onRunDone` (from FindingsTab only) invalidates active runs + history + `refetchReviews()`. Run start switches to the findings tab. `setParam` writes the URL query. |
| `client/src/lib/hooks/keys.ts:8-40`, `keys.test.ts` | Key factory and pinned literals. |
| `client/src/lib/hooks/reviews.ts:52-247` | `usePrReviews`. `useDeleteRun`, `useDeleteReview`, `useRunReview`, `useFindingAction` (invalidate `reviews(prId)` when `prId` is passed). `useRunStateInvalidation`. |
| `client/src/lib/hooks/intent.ts` | Hook-file pattern for an M3 GET. |
| `client/src/vendor/ui/primitives/tokens.ts:6-14`, `primitives/index.ts:2` | `SEV[sev] = {c,bg,icon,label}`, exported from `@devdigest/ui`. |
| `client/src/vendor/ui/shell/AppFrame.tsx:29` | The scroll container is `<main overflow:auto>`, so `position: sticky; top: 0` works when no ancestor between it and the header has `overflow: hidden`. |
| `client/messages/en/prReview.json:56-65` | `smartDiff` has `coreLabel`, `wiringLabel`, `boilerplateLabel`, `largeTitle`, `largeBody`, `filesCount`, `findingLines`, `groupedByRole`. |
| `client/messages/en/shell.json:33-44` | `diffViewer.*` strings used by FileCard/OutdatedComments. |
| `e2e/specs/05-pr-diff.flow.json` | Opens Files changed on seeded PR #482 and waits for the text `src/config.ts`. That file is core, so its group is expanded by default and the flow keeps passing. |
| `server/src/db/seed.ts:125-175` | PR #482 files have no patch. The seed review has `agentId` null and findings on `src/config.ts:12` and `src/api/users.ts:45`. Both land in the unanchored block (a good manual check). |
| `.claude/skills/pr-self-review/routing.json` | Skill routing used for every task's Skills line. |
| `.claude/skills/onion-architecture/SKILL.md` (§2-4, §5) | Placement: pure rules in `domain/`, `constants.ts` is domain, service owns orchestration, repository returns mapped types. Rule 13: derivations (latest round) are pure functions, not repository logic. |
| `.claude/skills/onion-architecture/references/layers-and-placement.md:75-87` | Cross-module access goes through `<other>/index.ts`. |
| `.claude/skills/frontend-architecture/SKILL.md` (§1, §2, §6, §7) | Promote to `components/` on a 2nd consumer. Pure helpers live in `helpers`/topic files with tests. Keys defined once. Pages only compose. No `export *`. |
| `.claude/skills/frontend-architecture/references/examples.md:135-165` | Promotion recipe: move the component with its helpers/constants/tests. A shared component must not import from a route. |
| `.claude/skills/fastify-best-practices/SKILL.md` | Schema-first routes. Test with `inject()`. |
| `.claude/skills/drizzle-orm-patterns/SKILL.md` | `select().from().where(and(...)).orderBy(desc(...))`. Use `inArray` for sets. |
| `.claude/skills/zod/SKILL.md` | `schema-use-enums`. Export schema + `z.infer` type. Validate at the boundary. |
| `.claude/skills/typescript-expert/SKILL.md` (Code Review Checklist) | Strict types. Exhaustive `Record<Union,…>` instead of `string` keys. |
| `.claude/skills/security/SKILL.md` (A01, A05) | Ownership check on id-addressed reads (workspace scoping). React JSX escapes; `Markdown` renders LLM text (existing). |
| `.claude/skills/react-best-practices/SKILL.md` | Derive, don't store. Effects only for external sync. No `{count && …}`. `aria-label` on icon-only buttons. Max ~200 lines per component. |
| `.claude/skills/react-testing-library/SKILL.md` (Query Priority, userEvent, Module mock) | Role/text queries. `userEvent.setup()`. Mock at the hook boundary. |
| `.claude/skills/next-best-practices/SKILL.md`, `suspense-boundaries.md` | `useSearchParams` is already used by the client page. Reading `?order` stays in `page.tsx`. |
| `.claude/skills/mermaid-diagram/SKILL.md` | Keep the API-map flowchart minimal and purposeful. |

## 4. Affected modules & contracts

- **Shared schemas** (`server/src/vendor/shared/contracts/brief.ts:81`). **CONTRACT CHANGE** (additive):
  ```ts
  export const SmartDiffRole = z.enum(['core', 'tests', 'wiring', 'docs', 'boilerplate']);
  ```
  `SmartDiffFile` / `SmartDiffGroup` / `SmartDiff` / `SmartDiffResponse` are unchanged. Then run
  `./scripts/check-shared.sh --fix` (the client copy becomes identical).
- **API route** (new): `GET /pulls/:id/smart-diff`
  - params `IdParams` (uuid). Invalid → 422.
  - 200 → `SmartDiffResponse`:
    ```
    { groups: [ {role:'core',files:[...]}, {role:'tests',…}, {role:'wiring',…}, {role:'docs',…}, {role:'boilerplate',…} ],
      split_suggestion: { too_big: false, total_lines: Σ(additions+deletions), proposed_splits: [] } }
    ```
    Every file has `{ path, additions, deletions, finding_lines: number[] }`. `finding_lines` holds the unique,
    ascending `start_line`s of non-dismissed latest-round findings whose `file === path`.
  - 404 `not_found` when the PR is unknown or belongs to another workspace.
  - No LLM, no GitHub, no git.
- **Server module** `server/src/modules/smart-diff/`. Public pure surface in `index.ts`:
  ```ts
  export function classifyFile(path: string): SmartDiffRole;
  export const ROLE_ORDER: readonly SmartDiffRole[]; // ['core','tests','wiring','docs','boilerplate']
  export interface SmartDiffSourceFile { path: string; additions: number; deletions: number }
  export interface SmartDiffSourceFinding { file: string; startLine: number; dismissed: boolean }
  export function buildSmartDiff(
    files: readonly SmartDiffSourceFile[],
    findings: readonly SmartDiffSourceFinding[],
  ): SmartDiff;
  ```
  The repository returns mapped types only (no `$inferSelect` crosses the service boundary).
- **DB tables**: read-only access to `pull_requests` (workspace-scoped), `pr_files`, `reviews` (`kind='review'`)
  and `findings`. **No migration.**
- **Cross-module**: `pulls/index.ts` additionally exports `latestReviewPerAgent` and the type `ReviewRoundRow`.
- **Client**:
  - Hook `useSmartDiff(prId)` (`src/lib/hooks/smart-diff.ts`) with key `queryKeys.prSmartDiff(prId) = ["pr-smart-diff", prId]`.
  - Invalidated from `useRunReview`, `useDeleteRun`, `useDeleteReview`, `useFindingAction`, `useRunStateInvalidation`
    and the new `useInvalidateOnRunsSettled`.
  - Page `page.tsx`: reads `?order`, passes `order`/`onOrderChange` to DiffTab, and calls the settle hook.
  - `DiffTab`: toolbar, data wiring.
  - `src/components/findings/FindingCard/` (moved).
  - `src/components/diff-viewer/`: `findings.ts`, `smart-diff.ts`, new `FileGroup/` and `UnanchoredFindings/`, edited
    `DiffViewer`/`FileCard`/`CodeLine`/`constants`/`index`.
  - Messages: `messages/en/prReview.json` → `smartDiff.*`.
  - New client-side view contract (in `components/diff-viewer/findings.ts`):
    ```ts
    export interface DiffFindingsApi {
      findings: FindingRecord[];          // latest round, all (incl. dismissed) — cards
      fileFindingLines: Map<string, number[]> | null; // from SmartDiff (counted only) — dots/stripes; null = not loaded
      showFindings: boolean;              // same toggle as GitHub comments
      pending: boolean;
      onAction: (findingId: string, action: FindingActionKind) => void;
    }
    ```

## 5. Tasks

### T0 [docs] Write the two specs + README index rows
- Files:
  - `server/specs/m3-smart-diff.md` (new)
  - `client/specs/m3-smart-diff.md` (new)
  - `server/specs/README.md` (edit)
  - `client/specs/README.md` (edit)
- Change: Copy the drafts from §10 verbatim. Neither specs README has an index today, so add a short "## Specs"
  list to each. List every existing spec file in that folder plus the new one, one line each:
  `- [m3-smart-diff.md](./m3-smart-diff.md) — Smart Diff …`.
- Skills: — (markdown only; routing.json excludes `**/*.md`)
- Depends on: —
- Acceptance: both specs exist and match §10. Both READMEs link them.
- Verify: `ls server/specs/m3-smart-diff.md client/specs/m3-smart-diff.md`

### T1 [shared] Extend `SmartDiffRole` — CONTRACT CHANGE (additive)
- Files:
  - `server/src/vendor/shared/contracts/brief.ts` (edit, line 81)
  - `client/src/vendor/shared/contracts/brief.ts` (synced by script)
  - `server/test/contracts.test.ts` (edit)
- Change:
  - Set the enum to `['core','tests','wiring','docs','boilerplate']` (this order mirrors `ROLE_ORDER`).
  - Run `./scripts/check-shared.sh --fix` from the repo root.
  - Extend the `SmartDiff` contract test so it parses groups with roles `tests` and `docs`, and rejects an unknown
    role (`'misc'`).
- Skills: zod, typescript-expert
- Depends on: T0
- Acceptance: both copies are identical. Server and client typecheck. The new contract test passes.
- Verify:
  - `./scripts/check-shared.sh`
  - `cd server && pnpm exec vitest run test/contracts.test.ts && pnpm typecheck`
  - `cd client && pnpm typecheck`

### T2 [server] Pure classifier + builder (domain ring), table test FIRST
- Files:
  - `server/src/modules/smart-diff/constants.ts` (new)
  - `server/src/modules/smart-diff/domain/classify.ts` (new)
  - `server/src/modules/smart-diff/domain/build.ts` (new)
  - `server/src/modules/smart-diff/index.ts` (new)
  - `server/test/smart-diff-classify.test.ts` (new)
  - `server/test/smart-diff-build.test.ts` (new)
- Change:
  - **Write `smart-diff-classify.test.ts` first.** It is an `it.each` table of path → role. Each contested row
    carries a decision comment:
    - `src/__tests__/__snapshots__/x.snap` → `boilerplate`. Boilerplate is checked before tests, and a snapshot is
      generated output.
    - `.claude/skills/security/SKILL.md` → `wiring`. Agent/tool config is checked before docs.
    - `e2e/README.md` → `tests`. Tests are checked before docs. This is the starter rule order and a user decision.
  - Other rows to include:
    - `pnpm-lock.yaml`, `client/pnpm-lock.yaml`, `package-lock.json` → boilerplate
    - `src/index.ts` → wiring
    - `vitest.config.ts` → wiring
    - `package.json` → core (strict starter list: not a wiring pattern — user decision)
    - `tsconfig.json` → wiring
    - `.github/workflows/ci.yml` → wiring
    - `docs/a.md` → docs
    - `README.md` → docs
    - `server/specs/m3-smart-diff.md` → docs (a `specs/` folder is NOT tests)
    - `src/foo.ts` → core
    - `src/foo.test.ts` → tests
    - `src/Foo.test.tsx` → tests
    - `src/foo.spec.ts` → tests
    - `.env.local` → wiring
    - `src/types.generated.ts` → boilerplate
    - `dist/app.min.js` → boilerplate
    - `src/index.tsx` → core (barrel rule is `index.ts`/`index.js` only)
    - `scripts/dev.sh` → core (not in the starter list)
    - `server/test/x.ts` → tests
    - `client/src/App.tsx` → core
    - `e2e/package.json` → tests (`e2e/**` is a tests rule)
    - `./src/foo.ts` → core (leading `./` stripped)
    - `SRC/Foo.TEST.ts` → tests (case-insensitive)
  - `constants.ts`, the single home of the rules:
    - `ROLE_ORDER` (display order).
    - `ROLE_RULES: readonly { role: SmartDiffRole; patterns: readonly RegExp[] }[]`, in MATCH order boilerplate →
      tests → wiring → docs. `core` is the fallback.
    - The pattern lists come from the spec (§10 server spec, "Classification rules").
    - Only `import type { SmartDiffRole } from '@devdigest/shared'`.
  - `domain/classify.ts`: `classifyFile(path)`.
    - Normalise: `\` → `/`, strip leading `./` and `/`.
    - Test each rule's regexes (case-insensitive). The first match wins. Otherwise `core`.
    - No I/O, no new dependency.
  - `domain/build.ts`: `buildSmartDiff(files, findings)`.
    - Always emit 5 groups in `ROLE_ORDER`. An empty group has `files: []`.
    - Files keep their input order inside a group.
    - `finding_lines` = unique, ascending `startLine` of findings with `!dismissed && file === path`.
    - Findings for paths not in `files` are ignored.
    - `split_suggestion = { too_big: false, total_lines: Σ(additions+deletions), proposed_splits: [] }`.
    - `pseudocode_summary` is omitted.
  - `index.ts` exports ONLY the pure surface: `classifyFile`, `buildSmartDiff`, `ROLE_ORDER`, and the source types.
    It must NOT export compose/service. Importing it must load no Fastify or Drizzle, because L08 will use it as a
    prompt pre-filter. Add a header comment saying so.
  - `smart-diff-build.test.ts` cases:
    - 5 groups in order with empty groups present.
    - Group file order preserved.
    - 2 findings on 1 file → `finding_lines` has 2 entries. 1 file is counted as "with findings" (a client-side count,
      but pin that the lines are per file).
    - Duplicate `startLine` is deduplicated and sorted.
    - A dismissed finding is excluded.
    - A finding on an unknown path is ignored.
    - `total_lines` sum.
    - The output passes `SmartDiff.parse`.
- Skills: onion-architecture, typescript-expert, security (tests: typescript-expert)
- Depends on: T1
- Acceptance: all table rows pass. `smart-diff/constants.ts` and `domain/**` import nothing but `@devdigest/shared`
  types and each other. `arch:check` is green (domain purity).
- Verify:
  - `cd server && pnpm exec vitest run test/smart-diff-classify.test.ts test/smart-diff-build.test.ts`
  - `pnpm arch:check`

### T3 [server] Expose `latestReviewPerAgent` through the pulls public surface
- Files: `server/src/modules/pulls/index.ts` (edit)
- Change: add `export { latestReviewPerAgent } from './status.js';` and `export type { ReviewRoundRow } from './status.js';`.
  Do not change the function itself. It is already covered by `test/pulls-status.test.ts:117`.
- Skills: onion-architecture, typescript-expert, security
- Depends on: —
- Acceptance: `arch:check` stays green (another module importing `pulls/status.ts` directly would violate
  `onion-no-cross-module-internals`).
- Verify: `cd server && pnpm typecheck && pnpm arch:check`

### T4 [server] smart-diff repository, service, compose, route, registration + tests
- Files:
  - `server/src/modules/smart-diff/repository.ts` (new)
  - `server/src/modules/smart-diff/service.ts` (new)
  - `server/src/modules/smart-diff/compose.ts` (new)
  - `server/src/modules/smart-diff/routes.ts` (new)
  - `server/src/modules/index.ts` (edit)
  - `server/test/smart-diff-service.test.ts` (new)
  - `server/test/smart-diff.it.test.ts` (new)
- Change:
  - `repository.ts` (`SmartDiffRepository(db)`), all methods returning mapped plain types:
    - `findPr(workspaceId, prId): Promise<{ id: string } | undefined>`. Workspace-scoped `pull_requests` lookup.
    - `listFiles(prId): Promise<SmartDiffSourceFile[]>`. `pr_files` path/additions/deletions in stored order. No
      `orderBy`; this mirrors `loadPersistedDetail`. The client re-orders by GitHub order anyway (T8).
    - `listReviewRows(prId): Promise<ReviewRoundRow[]>`. `kind='review'`, `orderBy(desc(createdAt))`. Copy
      `pulls/repository.ts:104-111`.
    - `listFindings(reviewIds): Promise<SmartDiffSourceFinding[]>`. `inArray(reviewId)` → `{file, startLine, dismissed: dismissedAt != null}`.
  - `service.ts`: `SmartDiffService(repo: Pick<SmartDiffRepository, …>)`. There are no other deps and no LLM/GitHub/git.
    `get(workspaceId, prId)` does the following:
    - `findPr`, else `NotFoundError('Pull request not found')`.
    - `listFiles` ∥ `listReviewRows`.
    - `latestReviewPerAgent(rows).get(prId) ?? []` (imported from `../pulls/index.js`).
    - If there are no round ids, use `[]`. Otherwise call `listFindings(roundIds)`.
    - Return `buildSmartDiff(files, findings)`.
    - The "latest round" decision stays in pure code (onion rule 13), not SQL.
  - `compose.ts`: `createSmartDiffService(container: Pick<Container,'db'>)` → `new SmartDiffService(new SmartDiffRepository(container.db))`.
  - `routes.ts`:
    ```ts
    app.get('/pulls/:id/smart-diff',
      { schema: { params: IdParams, response: { 200: SmartDiffResponse } } },
      async (req) => service.get((await getContext(app.container, req)).workspaceId, req.params.id));
    ```
    Add a header comment ("M3 — Smart Diff; never calls a model"). The route imports `./compose.js` (same module).
  - `modules/index.ts`: `import smartDiff from './smart-diff/routes.js'` plus the entry `smartDiff`.
  - `smart-diff-service.test.ts` (unit, stub repo, no DB):
    - Unknown PR → `NotFoundError`.
    - Two reviews of agent A (newer first) + one of agent B → `listFindings` is called with only [A-newest, B].
    - No reviews → `listFindings` is not called, and all 5 groups are present with empty `finding_lines`.
  - `smart-diff.it.test.ts` (Testcontainers; copy the setup from `intent.it.test.ts:40-86`):
    - Seed a PR with files `src/a.ts`, `src/a.test.ts`, `pnpm-lock.yaml`, `docs/x.md`.
    - (a) GET before any review → 200, 5 groups in order, `pnpm-lock.yaml` in boilerplate, all `finding_lines`
      empty, `SmartDiff.parse(body)` passes.
    - (b) Insert 2 `kind:'review'` reviews for the same agent with explicit `createdAt` (older/newer) + findings
      on different lines → `finding_lines` comes only from the newer one.
    - (c) A dismissed finding in the newest review is not in `finding_lines`.
    - (d) A `kind:'summary'` review's findings are ignored.
    - (e) Unknown uuid → 404. Non-uuid → 422.
    - (f) PR from another workspace → 404.
    - (g) `MockLLMProvider` passed for `openai`/`openrouter`/`anthropic` → `llm.calls` stays `[]` after all GETs.
- Skills:
  - onion-architecture, typescript-expert, security (all files)
  - fastify-best-practices (`routes.ts`)
  - drizzle-orm-patterns (`repository.ts`)
  - zod (only if a file imports `zod`; the planned route doesn't)
  - tests: typescript-expert
- Depends on: T2, T3
- Acceptance:
  - All tests pass.
  - `arch:check` is green with the baseline unchanged (`git diff server/.dependency-cruiser-known-violations.json` is empty).
  - No `container.db` in the service or routes.
  - `grep -rn "llm\|github\|git" server/src/modules/smart-diff/service.ts` shows no dependency.
- Verify:
  - `cd server && pnpm exec vitest run test/smart-diff-service.test.ts`
  - `pnpm exec vitest run smart-diff.it` (Docker)
  - `pnpm typecheck && pnpm arch:check`

### T5 [client] Promote FindingCard to `src/components/findings/`
- Files:
  - `client/src/components/findings/FindingCard/{FindingCard.tsx,constants.ts,helpers.ts,styles.ts,index.ts,FindingCard.test.tsx}`
    (moved via `git mv` from `src/app/repos/[repoId]/pulls/[number]/_components/FindingCard/`)
  - `…/_components/FindingsPanel/FindingsPanel.tsx` (edit import)
  - `…/_components/RunHistory/SeverityCountPopover.tsx` (edit import)
- Change:
  - Move the whole folder unchanged, with its helpers/constants/styles/test (frontend-architecture example 5).
  - `index.ts` exports `FindingCard` (+ default) and `lineLabel` as explicit named re-exports (no `export *`).
  - Consumers import `@/components/findings/FindingCard`. `SeverityCountPopover` must stop reaching into
    `../FindingCard/helpers`.
  - In the moved test, fix the messages import path to `../../../../messages/en/prReview.json`.
  - No behaviour change.
- Skills:
  - frontend-architecture, security, react-best-practices (component files)
  - next-best-practices (the two `app/` files)
  - react-testing-library (test)
- Depends on: —
- Acceptance:
  - The old folder is gone.
  - `git grep -n "_components/FindingCard"` returns nothing.
  - The FindingCard and FindingsPanel tests pass.
  - `arch:check` + lint are green.
- Verify: `cd client && pnpm vitest run FindingCard FindingsPanel SeverityCountPopover && pnpm lint && pnpm arch:check`

### T6 [client] Query key, `useSmartDiff`, invalidation, run-settle hook
- Files:
  - `client/src/lib/hooks/keys.ts` (edit)
  - `client/src/lib/hooks/keys.test.ts` (edit)
  - `client/src/lib/hooks/smart-diff.ts` (new)
  - `client/src/lib/hooks/reviews.ts` (edit)
  - `client/src/lib/hooks/reviews.test.tsx` (new)
  - `client/src/app/repos/[repoId]/pulls/[number]/page.tsx` (edit)
- Change:
  - `queryKeys.prSmartDiff = (prId: Id) => ["pr-smart-diff", prId] as const`. Pin it in `keys.test.ts`.
  - `smart-diff.ts`: `useSmartDiff(prId)` → `useQuery({ queryKey: queryKeys.prSmartDiff(prId), queryFn: () => api.get<SmartDiffResponse>(\`/pulls/${prId}/smart-diff\`), enabled: !!prId })`.
    Use `import type` from shared only. Do NOT add it to the `lib/hooks/index.ts` barrel (frontend-architecture §7).
  - `reviews.ts`:
    - Also invalidate `prSmartDiff(prId)` in `useDeleteRun`, `useDeleteReview`, `useRunReview.onSuccess`, and
      `useFindingAction.onSuccess` (when `prId` is set).
    - Add `invalidateReviewResults()` to `useRunStateInvalidation`. It invalidates `reviews(prId)` + `prSmartDiff(prId)`.
    - New hook `useInvalidateOnRunsSettled(prId, liveRunCount)`. It keeps the previous count in a ref, and when the
      count goes from > 0 to 0 it calls active-runs + run-history + review-results invalidation. The effect
      synchronises with server state observed through polling, which is an external system, so it is a legitimate
      effect.
  - `page.tsx`:
    - Call `useInvalidateOnRunsSettled(prId, liveRunIds.length)`.
    - Replace `refetchReviews()` in `onRunDone` with `invalidateReviewResults()`. There is one invalidation path, and a
      double call is harmless because React Query dedupes in-flight refetches.
    - Remove the now-unused `refetch: refetchReviews` destructure if nothing else uses it.
  - `reviews.test.tsx`: `renderHook` with a real `QueryClient` + `vi.spyOn(qc, 'invalidateQueries')`.
    - (a) rerender live count 1 → 0 → called with `["reviews",p]` and `["pr-smart-diff",p]`.
    - (b) 0 → 0 → not called.
    - (c) `useFindingAction` success with `prId` → invalidates `["pr-smart-diff",p]` (mock `../api`).
- Skills:
  - frontend-architecture, security, react-best-practices (`lib/hooks/*`)
  - next-best-practices (`page.tsx`)
  - react-testing-library (tests)
- Depends on: T1
- Acceptance: keys test pins the new literal. The settle test passes. Pages still never call `useQueryClient`.
- Verify: `cd client && pnpm vitest run keys reviews && pnpm typecheck && pnpm arch:check`

### T7 [client] i18n keys under `prReview.smartDiff`
- Files: `client/messages/en/prReview.json` (edit)
- Change: keep the existing keys and add the following (ICU plurals where counted):
  - `testsLabel` "Tests", `docsLabel` "Docs"
  - `coreHint` "Business logic — review first", `testsHint` "Tests and fixtures", `wiringHint` "Config, build,
    CI, barrels, agent setup", `docsHint` "Documentation", `boilerplateHint` "Lock files, snapshots, generated"
  - `smartOrder` "Smart order", `originalOrder` "Original order", `orderLabel` "File order"
  - `summary` "{files, plural, one {# file} other {# files}} · +{additions} −{deletions}"
  - `filesChanged` "Files changed · {count} files"
  - `showComments` "Show comments ({count})", `hideComments` "Hide comments ({count})"
  - `noReviewYet` "Review not run yet"
  - `filesWithFindings` "{count, plural, one {# file} other {# files}} with findings" (aria-label / title for `● N`)
  - `fileHasFindings` "This file has review findings" (aria-label for the dot)
  - `unanchoredFindings` "{count, plural, one {# finding} other {# findings}} not on a changed line"
  - `sevLabel`: `{ "critical": "blocker", "warning": "warning", "suggestion": "suggestion" }`
- Skills: frontend-architecture (strings in `messages/`)
- Depends on: —
- Acceptance: the JSON is valid. Existing keys are unchanged.
- Verify: `cd client && node -e "require('./messages/en/prReview.json')"` (read-only parse), then the T10/T11 tests

### T8 [client] Pure diff-viewer helpers: latest round, partition, severity, group alignment
- Files:
  - `client/src/components/diff-viewer/findings.ts` (new)
  - `client/src/components/diff-viewer/findings.test.ts` (new)
  - `client/src/components/diff-viewer/smart-diff.ts` (new)
  - `client/src/components/diff-viewer/smart-diff.test.ts` (new)
  - `client/src/components/diff-viewer/constants.ts` (edit)
- Change:
  - `findings.ts` (React-free):
    - `latestRoundFindings(reviews: ReviewRecord[]): FindingRecord[]`. Reviews arrive newest-first. Keep the first
      `kind==='review'` review per `agent_id` (null = one bucket), the same rule as server `latestReviewPerAgent`,
      and flatten its findings.
    - `isCounted(f) = !f.dismissed_at`.
    - `findingsByPath(findings): Map<string, FindingRecord[]>`.
    - `findingKey(f) = lineKey("RIGHT", f.start_line)`.
    - `partitionFindings(fileFindings, renderedKeys): { byKey: Map<string, FindingRecord[]>; unanchored: FindingRecord[] }`.
      This mirrors `partitionThreads`.
    - `topSeverity(findings): Severity | null`. Counted findings only. CRITICAL > WARNING > SUGGESTION.
    - Also export the `DiffFindingsApi` type (§4).
  - `constants.ts`:
    - `SEV_LINE_LABEL_KEY: Record<Severity, "critical"|"warning"|"suggestion">` (CRITICAL→critical …), used as
      `smartDiff.sevLabel.<key>`.
    - `SEV_RANK: Record<Severity, number>`.
  - `smart-diff.ts`: `alignGroups(files: PrFile[], smartDiff: SmartDiffResponse): AlignedGroup[] | null`.
    - `AlignedGroup = { role: SmartDiffRole; files: PrFile[] }`.
    - Map group paths to `PrFile` by path. Order the files inside each group by their index in `files` (GitHub order).
    - Return `null` when the path sets differ (stale smart-diff vs a refreshed detail). The caller then falls back to
      Original order.
    - Also `fileFindingLines(smartDiff): Map<string, number[]>` and `filesWithFindings(group, lines): number` (count of
      files whose `finding_lines.length > 0`).
  - Tests:
    - latest round across 2 agents + rerun.
    - summary review ignored.
    - partition anchored vs unanchored (line not in patch).
    - `topSeverity` ignores dismissed.
    - `alignGroups` happy path, GitHub order inside a group, mismatch → null.
    - `filesWithFindings` counts files, not lines.
- Skills: frontend-architecture, security (tests: react-testing-library)
- Depends on: T1, T6 (types only)
- Acceptance: all helpers are pure, with branch coverage in their tests.
- Verify: `cd client && pnpm vitest run findings smart-diff`

### T9 [client] FileCard dot + CodeLine stripe/label + inline FindingCard + unanchored block
- Files:
  - `client/src/components/diff-viewer/CodeLine/CodeLine.tsx` (edit)
  - `client/src/components/diff-viewer/FileCard/FileCard.tsx` (edit)
  - `client/src/components/diff-viewer/UnanchoredFindings/{UnanchoredFindings.tsx,index.ts}` (new)
  - `client/src/components/diff-viewer/styles.ts` (edit)
- Change:
  - `FileCard` gets a new optional prop `findings?: DiffFindingsApi`.
    - It computes this file's findings (`findingsByPath`).
    - It partitions them against the rendered keys (same `renderedKeys` set as the threads; compute it once).
    - Dot: show a small round dot next to the path when `findings.fileFindingLines?.get(path)?.length > 0`. Colour it
      with `SEV[topSeverity].c`, falling back to `var(--accent)`. It has no number and an `aria-label` from
      `smartDiff.fileHasFindings`, and it sits separately from the `MessageSquare` counter.
    - At the end of the body (after `OutdatedComments`), render `<UnanchoredFindings>` when `findings.showFindings`.
  - `CodeLine` gets a new optional prop `lineFindings?: FindingRecord[]` plus the `findings` api.
    - When it has counted findings: a 3px left stripe on the row in `SEV[top].c` (per-side longhand), and a right-aligned
      label `t('smartDiff.sevLabel.'+key)` in that colour (icon optional, from `SEV[top].icon`).
    - The stripe and label stay even when cards are hidden.
    - Under the row, when `showFindings`, render each line finding as
      `<FindingCard f defaultExpanded pending onAction={(a)=>api.onAction(f.id,a)} />` from `@/components/findings/FindingCard`.
      Clicking the header collapses it (P3; existing behaviour).
    - Dismissed findings render muted (existing FindingCard style) with no stripe contribution.
  - `UnanchoredFindings`: footer block modelled on `OutdatedComments` (`cs.outdatedWrap`/`outdatedTitle`), with the
    title `smartDiff.unanchoredFindings` and FindingCards (default expanded).
  - Without a `findings` prop, the DiffViewer behaves exactly as today (keep backward compatibility).
- Skills: frontend-architecture, security, react-best-practices
- Depends on: T5, T7, T8
- Acceptance: covered by the T10 RTL test. Components stay ≤ ~200 lines; extract a `LineFindings` sub-component in
  `CodeLine/` if needed.
- Verify: `cd client && pnpm typecheck && pnpm lint && pnpm arch:check`

### T10 [client] FileGroup + grouped DiffViewer + RTL test
- Files:
  - `client/src/components/diff-viewer/FileGroup/{FileGroup.tsx,constants.ts,styles.ts,index.ts}` (new)
  - `client/src/components/diff-viewer/DiffViewer/DiffViewer.tsx` (edit)
  - `client/src/components/diff-viewer/index.ts` (edit)
  - `client/src/components/diff-viewer/DiffViewer/DiffViewer.test.tsx` (new)
- Change:
  - `FileGroup/constants.ts`: `ROLE_META: Record<SmartDiffRole, { labelKey; hintKey; color; defaultOpen }>`.
    - core, tests, wiring: open. docs, boilerplate: closed.
    - Colours come from existing CSS vars (`--accent`, `--sugg`, `--info`, `--text-secondary`, `--text-muted`;
      verify they exist in `globals.css`).
    - Type it as an exhaustive `Record`, so a future enum value breaks typecheck.
  - `FileGroup` props: `{ role, files: PrFile[], findingFiles: number | null, reviewRan: boolean, commenting?, findings? }`.
    - Header: chevron, role colour chip, `t(labelKey)`, a muted hint, `smartDiff.filesCount`, and on the right `● N`
      (N = `findingFiles`, shown only when `reviewRan`, with `aria-label` `filesWithFindings`).
    - The header is `position: sticky; top: 0; zIndex` with an opaque background. The group wrapper must NOT use
      `overflow: hidden`.
    - Local `open` state is initialised from `defaultOpen`.
    - An empty group renders the header only, muted, with "0 files", and is not expandable (no chevron toggle).
    - Expanded: `FileCard`s. Each still auto-expands by `AUTO_EXPAND_MAX_LINES`.
  - `DiffViewer` gets new optional props `groups?: AlignedGroup[] | null`, `findings?: DiffFindingsApi`, `reviewRan?: boolean`.
    - `groups` set → render `FileGroup` per group in the given order (the server order).
    - Otherwise → the flat list as today (Original order).
    - Pass `findings` down to every `FileCard`.
  - `index.ts` adds explicit named exports: `alignGroups`, `latestRoundFindings`, `fileFindingLines`, types
    `DiffFindingsApi` and `AlignedGroup`.
  - `DiffViewer.test.tsx` (RTL + `userEvent.setup()`, `NextIntlClientProvider` with the real `prReview` + `shell`
    messages). Fixture: 6 files incl. `pnpm-lock.yaml`, `docs/a.md`, `src/a.ts` (patch with lines 10-12),
    `src/b.ts`, `src/a.test.ts`, and an empty `wiring` group. Assertions:
    - (1) Group headers appear in order Core, Tests, Wiring, Docs, Boilerplate, and Wiring shows "0 files".
    - (2) The Docs and Boilerplate bodies are not rendered (paths `docs/a.md`/`pnpm-lock.yaml` file bodies hidden;
      headers visible). A click expands them, and `pnpm-lock.yaml` is under Boilerplate.
    - (3) 2 findings in `src/a.ts` + 1 in `src/b.ts` → Core shows `● 2`.
    - (4) The `src/a.ts` header has the dot (`aria-label`), a clean file has none, and the comment counter is separate.
    - (5) The card for the finding on line 11 renders right after line 11's row with severity, title and rationale,
      and the "blocker" label is on that row.
    - (6) A finding on line 99 → in the "not on a changed line" block at the end of the file.
    - (7) A dismissed finding renders muted (its "dismissed" tag), no dot if it is the only one, not counted in `● N`.
    - (8) `showFindings=false` → no cards and no unanchored block, but the label "blocker" is still on line 11.
    - (9) Clicking a card header collapses its rationale.
    - (10) Accept → `onAction('f1','accept')`.
    - (11) The group header style has `position: sticky`.
- Skills: frontend-architecture, security, react-best-practices (tests: react-testing-library)
- Depends on: T9
- Acceptance: the test passes. Without `groups`, the flat list is unchanged (e2e `05-pr-diff` behaviour).
- Verify: `cd client && pnpm vitest run DiffViewer && pnpm lint && pnpm arch:check`

### T11 [client] DiffTab: data wiring, toolbar (order toggle, summary, Show/Hide, empty state), URL `?order`
- Files:
  - `client/src/app/repos/[repoId]/pulls/[number]/_components/DiffTab/DiffTab.tsx` (edit)
  - `…/DiffTab/_components/DiffToolbar/{DiffToolbar.tsx,index.ts}` (new)
  - `…/DiffTab/DiffTab.test.tsx` (new)
  - `client/src/app/repos/[repoId]/pulls/[number]/page.tsx` (edit)
- Change:
  - `page.tsx`: `const order = search.get("order") === "original" ? "original" : "smart"`. Pass
    `order`, `onOrderChange={(o) => setParam("order", o === "original" ? "original" : null)}`, `repoFullName` and
    `headSha={pr.head_sha}` to `DiffTab`.
  - `DiffTab`:
    - Data:
      - `usePrReviews(prId)` (cache shared with FindingsTab) → `latestRoundFindings`.
      - `useSmartDiff(prId)`.
      - `useFindingAction()`.
      - `usePrComments`/`useCreatePrComment` as today.
    - Derived values:
      - `reviewRan = reviews.some(r => r.kind === 'review')`.
      - `groups = order === 'smart' && smartDiff ? alignGroups(files, smartDiff) : null`. Loading, error or mismatch
        gives null, i.e. Original.
      - `fileFindingLines` from smartDiff.
    - `showComments` defaults to **true** (user decision). Posting still forces it to true.
    - `DiffFindingsApi.onAction = (id, a) => action.mutate({ findingId: id, action: a, prId })`.
    - Toolbar (`DiffToolbar`, presentational):
      - Title `smartDiff.filesChanged`.
      - Smart/Original segmented buttons (`Button kind="ghost"|"secondary"` with `active`, `aria-pressed`).
      - Summary `smartDiff.summary` (files, Σ additions, Σ deletions from `files`).
      - When `!reviewRan`, the muted caption `smartDiff.noReviewYet`, and no `●` counters anywhere (FileGroup gets
        `reviewRan=false`).
      - The Show/Hide button appears when comments + finding cards > 0. Its label is
        `smartDiff.showComments`/`hideComments` with count = GitHub comments + latest-round finding cards. One toggle
        drives both `commenting.showComments` and `findings.showFindings`.
    - No hard-coded strings remain in DiffTab/DiffToolbar.
  - `DiffTab.test.tsx`: `vi.mock("@/lib/hooks/reviews")` and `vi.mock("@/lib/hooks/smart-diff")` with exactly these
    specifiers (client INSIGHTS 2026-11-27).
    - (a) Default smart → group headers. Clicking "Original order" calls `onOrderChange('original')`. Rendering with
      `order="original"` shows the file paths in GitHub `files` order with no group headers.
    - (b) Toggle: the button reads "Hide comments (N)" by default (shown). Click → finding cards and GitHub threads
      gone, line label stays.
    - (c) No reviews → "Review not run yet" visible, no `●`.
    - (d) Accept on an inline card → `mutate({ findingId, action:'accept', prId })`.
    - (e) smart-diff still loading → flat Original list (no crash).
- Skills:
  - frontend-architecture, security, react-best-practices, next-best-practices (`app/` files)
  - react-testing-library (test)
- Depends on: T6, T7, T10
- Acceptance: tests pass. `page.tsx` stays composition-only (no data shaping beyond reading `?order`).
- Verify: `cd client && pnpm vitest run DiffTab && pnpm typecheck && pnpm lint && pnpm arch:check`

### T12 [docs] READMEs: API map + client route section
- Files:
  - `server/README.md` (edit)
  - `client/README.md` (edit)
- Change:
  - server:
    - Add a `smartDiff["smart-diff (M3)<br/>GET /pulls/:id/smart-diff"]` node to the `Repos_PRs` subgraph in the
      mermaid API map (`:64-89`).
    - Add a "### Smart Diff route (M3)" table after the Intent routes: response `SmartDiffResponse`; 404/422; no
      model call; link to the spec.
  - client:
    - Add `/pulls/:id/smart-diff` to the PR arrow label (`:35`).
    - Add a short "### PR page — Files changed (M3 Smart Diff)" section: hooks, `?order=original`, the toggle, and a
      link to `specs/m3-smart-diff.md`.
- Skills: mermaid-diagram
- Depends on: T4, T11
- Acceptance: the mermaid still parses (no syntax change other than one node). The links resolve.
- Verify: `git diff server/README.md client/README.md` (review)

### T13 [all] Final package checks + manual end-to-end
- Files: —
- Change: run every check. Then do the manual verification below. After any messages change, do a full page reload
  (client INSIGHTS).
- Skills: —
- Depends on: T0–T12
- Acceptance: §1 checklist ticked.
- Verify:
  - `cd server && pnpm typecheck && pnpm test && pnpm arch:check`
  - `cd client && pnpm typecheck && pnpm test && pnpm lint && pnpm arch:check`
  - `./scripts/check-shared.sh`
  - Manual (`./scripts/dev.sh`):
    - `curl -s 127.0.0.1:3001/pulls/<seeded PR #482 id>/smart-diff | jq '.groups[].role'` → 5 roles, and the API log
      shows no LLM call.
    - UI on PR #482: config/users/webhooks/ratelimit are in Core. The seed findings appear in the "not on a changed
      line" block because the seed has no patch, and `● 2` is shown.
    - On the user's test PR (lock file + core change + test + config/barrel): Run review → return to Files changed →
      `●` updates without a reload. Original order works.

## 6. Order & dependencies

T0 → T1 → T2 → T3 → T4 (server chain)
T0 → T5, T7 (independent of server)
T1 → T6 → T8 → T9 → T10 → T11 → T12 → T13
(T5 and T7 must be done before T9.) Server T4 and client T6 can proceed in parallel after T1.

## 7. Test plan

- New server tests:
  - `test/smart-diff-classify.test.ts` (table first)
  - `test/smart-diff-build.test.ts`
  - `test/smart-diff-service.test.ts` (stub repo)
  - `test/smart-diff.it.test.ts` (real PG, includes the no-LLM-call assertion)
  - extended `test/contracts.test.ts`
- New client tests:
  - `components/diff-viewer/findings.test.ts`
  - `components/diff-viewer/smart-diff.test.ts`
  - `components/diff-viewer/DiffViewer/DiffViewer.test.tsx`
  - `…/DiffTab/DiffTab.test.tsx`
  - `lib/hooks/reviews.test.tsx`
  - extended `lib/hooks/keys.test.ts`
  - moved `components/findings/FindingCard/FindingCard.test.tsx`
- Final checks per touched package:
  - server: typecheck, test, arch:check (baseline must not grow)
  - client: typecheck, test, lint, arch:check
  - `./scripts/check-shared.sh` (shared changed)
- e2e: no new flow and not required. The existing `05-pr-diff` flow should keep passing, because `src/config.ts` is
  core and expanded. Running `./scripts/e2e.sh` is optional if the stack is available.

## 8. Risks, assumptions, open questions

- **Rule-set definition.** The rules are strictly the course starter list (user decision, 2026-12-03); §10 lists them
  and the classifier table pins them, incl. `package.json` → core.
- **`index.ts` → wiring** is a heuristic. Some `index.ts` files hold real code (e.g. `server/src/adapters/depgraph/index.ts`).
  This was accepted per the brief example `src/index.ts → wiring`. `index.tsx` is NOT matched (React entry components
  stay core).
- **Rule order consequences** are pinned in the table: `e2e/package.json` → tests (tests before wiring), and
  `.claude/**/*.md` → wiring.
- **Duplicated "latest round" rule.** The rule exists on the server (`latestReviewPerAgent`, used for counters via
  `finding_lines`) and on the client (`latestRoundFindings`, used for cards). Both are pinned by tests with the same
  semantics (newest `kind:'review'` per agent, null agent = one bucket). A future divergence would show cards that
  don't match the dots.
- **Stale smart-diff vs refreshed detail.** `GET /pulls/:id` can replace `pr_files` from GitHub. If the smart-diff was
  fetched against the old file set, `alignGroups` returns null and the tab silently shows Original order until the
  next refetch. Assumption: this is acceptable. Possible follow-up: invalidate `prSmartDiff` when the `pull` query refetches.
- **`pr_files` has no order column.** The server keeps the stored order, and the client re-sorts each group by the
  detail `files` index, so "original order inside a group" doesn't depend on Postgres heap order.
- **Counters after review with 0 findings.** Assumption: once a review ran, every non-empty group shows `● N`, including
  `● 0`. Before any review, the caption replaces all counters (P3).
- **Stripe/label for dismissed-only lines.** Assumption: none, which is consistent with "dismissed: no dot, not
  counted". The card itself still renders muted.
- **Findings on files outside the PR file list** don't appear on the Files tab. They remain in the Findings tab.
- **Default toggle = shown** also shows GitHub comment threads by default. Today they are hidden by default. This is
  intended per the user decision but is a visible behaviour change.
- **Sticky header** relies on no `overflow: hidden` ancestor between `<main>` and the group header. `FileCard` uses
  `overflow: hidden`, but it is inside the group, not around the header. Verify manually.
- **Run start switches to the Findings tab** (`page.tsx:131`). The Smart Diff counters refresh through the settle hook
  when the user returns, with no reload.
- **Spec drafts:** my role only permits writing this plan file. The two specs and the README index rows are
  task T0, with the content in §10.

## 9. Notes for architecture & security reviewers

- **New endpoint** `GET /pulls/:id/smart-diff`:
  - Unauthenticated by design (local-only, 127.0.0.1).
  - uuid-validated `:id`.
  - Workspace-scoped PR lookup in `SmartDiffRepository.findPr`. 404 for other workspaces (IDOR check, covered in the IT
    test).
  - Global rate limit of 120/min applies (`app.ts:110`).
  - The response carries only paths, line counts and line numbers, with no finding text.
- **No model / GitHub / git calls.** The service takes only the repository. The IT test asserts zero LLM calls.
  No prompt inputs change.
- **Layering:**
  - `smart-diff/constants.ts` + `domain/**` are domain (purity enforced).
  - `index.ts` exports only the domain surface. compose is not re-exported, so L08 can import it without Fastify or Drizzle.
  - The service imports `../pulls/index.js` (public surface) and does not reach into `pulls/status.ts`.
  - The route imports only `./compose.js`.
  - The baseline must stay `[]`.
- **Client boundaries:**
  - FindingCard is promoted to `src/components/findings/` because `components/diff-viewer` must not import `app/`.
  - DiffTab (route) owns the data hooks. diff-viewer stays presentational and gets `DiffFindingsApi`.
  - No `export *`. Use `import type` only from `@devdigest/shared`.
- **LLM-authored text** (finding title/rationale/suggestion) is rendered through the existing FindingCard / `Markdown`
  primitive, the same as on the Findings tab. No new raw-HTML path.
- **Contract change** is additive only (enum widened). Older clients aren't a concern (local, copied contracts).

## 10. Spec drafts

### `server/specs/m3-smart-diff.md`

```markdown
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

This is STRICTLY the course starter list (user decision): no extra patterns. Anything else (e.g. `package.json`,
`scripts/**`, `Dockerfile`) is core.
| — | core | everything else |

Pinned decisions (unit table): `src/__tests__/__snapshots__/x.snap` → boilerplate; `.claude/skills/security/SKILL.md`
→ wiring; `e2e/README.md` → tests; `pnpm-lock.yaml` → boilerplate; `src/index.ts` → wiring; `vitest.config.ts` →
wiring; `docs/a.md` → docs; `server/specs/x.md` → docs; `src/foo.ts` → core.

## API
| Route | Response |
|---|---|
| `GET /pulls/:id/smart-diff` | `SmartDiffResponse` (validated by the route response schema) |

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
```

### `client/specs/m3-smart-diff.md`

```markdown
# M3 — Smart Diff (client)

## Goal
Files changed reads in role order and shows where the latest review round found problems: per group, per file and
under the exact line.

## Scope / Non-goals
- In: Smart / Original order toggle, role groups, `● N` group counter, file dot, line stripe + severity label,
  inline FindingCard with Accept/Dismiss, unanchored-findings block, shared Show/Hide comments toggle, empty state.
- Out: Findings/Agent runs tab changes, large-PR split banner, pseudocode summaries, new e2e flow.

## Behaviour
- Data: `useSmartDiff(prId)` (`GET /pulls/:id/smart-diff`, key `["pr-smart-diff", prId]`) for groups and counters;
  `usePrReviews(prId)` → latest round (newest `review` per agent) for the cards; `useFindingAction` for Accept/Dismiss.
- Order: `?order=original` → GitHub flat list; default (no param) → Smart. While smart-diff loads/fails, or its file
  set no longer matches the PR detail, the tab shows Original order.
- Groups: Core · Tests · Wiring · Docs · Boilerplate, each with colour, label, hint, "N files". Docs and Boilerplate
  start collapsed; others open; files inside auto-expand when ≤ 200 changed lines. Empty group: muted header,
  "0 files", not expandable. Group header is sticky while scrolling its files.
- Counters: `● N` = number of files in the group with ≥ 1 non-dismissed latest-round finding (from `finding_lines`).
  Before any review: no counters; a quiet "Review not run yet" caption in the toolbar.
- File: a dot (no number) next to the path when it has counted findings, separate from the GitHub comment counter.
- Line: the row at `RIGHT:start_line` gets a left stripe in the top severity's colour and a right label
  CRITICAL → "blocker", WARNING → "warning", SUGGESTION → "suggestion". Under it: the FindingCard (severity, title,
  rationale, suggestion, Accept/Dismiss), expanded by default, collapsible by clicking its header.
- Findings whose line isn't in the patch → a "N findings not on a changed line" block at the end of the file.
- Dismissed: card rendered muted; no dot, no stripe, not counted.
- Show/Hide comments: one toggle (default **shown**) hides GitHub threads AND finding cards (inline + unanchored);
  stripe and label stay. Button count = GitHub comments + finding cards.
- Freshness: Run review / finding action / run delete / a run settling (live runs → 0) invalidate `reviews` and
  `pr-smart-diff`, so counters update without a reload.
- All strings: `messages/en/prReview.json` → `smartDiff.*`.

## Acceptance criteria
- P1: 5 ordered groups with labels + counts; lock file in Boilerplate; docs/boilerplate collapsed; `● N` counts files;
  file dot; card under the right line; Original order restores GitHub order.
- P2: stripe + label mapping; Accept/Dismiss; unanchored block; one toggle hides finding cards and GitHub comments.
- P3: sticky group header; card collapses; empty state before first review; live counter update; i18n-only labels.

## Open questions
- Should a stale smart-diff (detail refreshed from GitHub) trigger an automatic refetch instead of the Original
  fallback?
```

## Implementation log
<!-- filled by implementer -->
- T0 ✅ 2026-12-03 22:12 — files: server/specs/m3-smart-diff.md, client/specs/m3-smart-diff.md, both specs/README.md; verify: ls → pass. Specs adjusted to user decisions (● 0 after a review ran; strict rule table).
- T1 ✅ 2026-12-03 22:15 — files: server+client vendor/shared/contracts/brief.ts, server/test/contracts.test.ts; verify: check-shared, contracts test (10 passed), server+client typecheck → pass
- T2 ✅ 2026-12-03 22:17 — files: server/src/modules/smart-diff/{constants,index}.ts, domain/{classify,build}.ts, test/smart-diff-{classify,build}.test.ts; verify: vitest (44+5 passed), arch:check → pass. Patterns are lower-case (path lower-cased first).
- T3 ✅ 2026-12-03 22:17 — files: server/src/modules/pulls/index.ts; verify: typecheck + arch:check → pass
- T4 ✅ 2026-12-03 22:18 — files: smart-diff/{repository,service,compose,routes}.ts, modules/index.ts, test/smart-diff-service.test.ts, test/smart-diff.it.test.ts; verify: vitest smart-diff (4 files, 56 passed incl. Docker IT), typecheck, arch:check (baseline unchanged) → pass
- T5 ✅ 2026-12-03 22:17 — files: client/src/components/findings/FindingCard/* (git mv), FindingsPanel.tsx, SeverityCountPopover.tsx imports; verify: vitest FindingCard FindingsPanel (9 passed), lint, arch:check → pass
- T6 ✅ 2026-12-03 22:19 — files: lib/hooks/{keys,keys.test,smart-diff,reviews,reviews.test}.ts(x), pulls/[number]/page.tsx; verify: vitest keys reviews (7 passed), typecheck, arch:check, lint → pass
- T7 ✅ 2026-12-03 22:19 — files: client/messages/en/prReview.json; verify: node parse (27 smartDiff keys) → pass
- T8 ✅ 2026-12-03 22:19 — files: diff-viewer/{findings,smart-diff}.ts(+tests), constants.ts; verify: vitest findings smart-diff (8 new passed) → pass
- T9 ✅ 2026-12-03 22:21 — files: diff-viewer/{CodeLine/CodeLine.tsx,CodeLine/LineFindings.tsx,FileCard/FileCard.tsx,UnanchoredFindings/*,styles.ts}; verify: typecheck, lint, arch:check → pass (extra file LineFindings.tsx = the sub-component the plan allows)
- T10 ✅ 2026-12-03 22:22 — files: diff-viewer/{FileGroup/*,DiffViewer/DiffViewer.tsx,DiffViewer.test.tsx,index.ts}; verify: vitest DiffViewer (7 passed), lint, arch:check → pass
- T11 ✅ 2026-12-03 22:21 — files: DiffTab.tsx, DiffTab/_components/DiffToolbar/*, DiffTab.test.tsx, page.tsx (?order); verify: vitest DiffTab (5 passed), typecheck, lint, arch:check → pass. repoFullName/headSha not passed to DiffTab (see report).
- T12 ✅ 2026-12-03 22:22 — files: server/README.md, client/README.md; verify: diff review → ok
- T13 ⚠️ 2026-12-03 22:23 — server: typecheck, test (41 files / 382 passed incl. Docker ITs), arch:check clean, baseline unchanged; client: typecheck, lint, arch:check, test (40 files / 164 passed); check-shared in sync. Manual UI/curl check SKIPPED (stack not started; network commands not allowed for this agent).

## Post-review fixes (2026-12-03)
- **A1 (architecture-reviewer, major):** the latest-round rule had a client copy. Now `SmartDiffResponse = SmartDiff.extend({ round_review_ids })`
  (both shared copies). The server service returns the round ids, the repository orders by `createdAt desc, id desc` (tie-breaker),
  and the client's `latestRoundFindings` is replaced by `roundFindings(reviews, round_review_ids)`. `reviewRan` comes from the round ids.
  Tests: service test, IT test (`round_review_ids` = newest review), `findings.test.ts`, DiffTab test (stale-rerun card hidden).
- **T11.C (plan-verifier, partial):** `repoFullName` / `headSha` now go page → DiffTab → `DiffFindingsApi` → FindingCard, so cards
  link to github.com like on Agent runs (DiffTab test asserts the href).
- Deferred by the user: A2 (`lineKey` in FileCard), A3 (`lineLabel` export), the "1 files" plural, the untested helper branches.

## Changes after the course walkthrough video (2026-12-03)
The course demo video (transcribed locally) states the acceptance behaviour; the user asked to match it:
- Docs/Boilerplate start collapsed only when they have NO files with findings; with findings they open by default
  (`FileGroup`: `userOpen ?? (defaultOpen || hasFindings)`). Supersedes "docs/boilerplate always collapsed".
- `● N` only when N > 0 (prototype + video). Supersedes the earlier user decision to show `● 0`.
- New group-header button "Collapse / Expand all files" (`openCommand` nonce → `FileCard`), as in the video.
- Tests: `DiffViewer.test.tsx` (+2 cases, dismissed case now asserts no counter). Client: 167 tests green.

