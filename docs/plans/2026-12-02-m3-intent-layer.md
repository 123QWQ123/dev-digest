# Development Plan: M3 Intent Layer (derived PR intent, intent-aware prompt, safe scope filter)

- Status: DONE            <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 2 (2026-12-03: user decisions — intent cost counts in `totalPrCost`; no e2e; plan approved)
- Date: 2026-12-02
- Modules: server | client | reviewer-core   (e2e: none — user decision 2026-12-03)

Source of truth for scope: the approved design
`~/.claude/plans/pasted-content-id-de2a-mighty-parrot-of-2c0943bd-4c17-4d47-82d2-e9105a85f0df.md`
plus the binding user decisions and research refinements in the request. Where this plan deviates
from the design, the deviation is called out inline and in §8.

## 1. Goal & done criteria

The reviewer learns *why* a PR exists. A cheap classifier call (feature model `review_intent`) derives
`{ summary, in_scope[], out_of_scope[] }` from the PR title/description, linked issues, referenced
plan/spec files (read at the PR head), commit messages and a diff outline. The intent is stored per PR
(`pr_intent`), shown as a card on the PR Overview, and injected into every reviewer prompt as untrusted
data. Each finding carries `scope: in|out|null`; a **safe** filter drops only out-of-scope
WARNING/SUGGESTION findings and never CRITICAL or `security`/`bug`.

Done criteria:
- [ ] `GET /pulls/:id/intent` returns `PrIntent | null`; `POST /pulls/:id/intent` (`{ force? }`)
      derives or re-derives synchronously; both workspace-scoped, rate-limited POST.
- [ ] Every review run derives intent when it is missing or `pr_intent.head_sha !== pull_requests.head_sha`;
      a classifier failure logs a warning in the Live Log and the review continues without intent.
- [ ] Concurrent derivations for the same `pr_id + head_sha` share one in-flight promise; only a second
      manual `force` POST while a manual `force` derivation runs gets 409.
- [ ] Reviewer prompt has `## PR intent (derived, untrusted)` after `## PR description` when intent exists;
      without intent the assembled prompt is byte-identical to today. `INJECTION_GUARD` text is unchanged.
- [ ] Findings have `scope` (`z.enum(['in','out']).nullable()`, required in JSON schema, `.catch(null)` in
      Zod); missing/invalid scope parses to `null` and the finding is kept.
- [ ] `applyScopeFilter`: drops only `out` + (WARNING|SUGGESTION) + category not in {security, bug};
      if that drops every `out` finding, the single most serious one is kept; skipped entirely when
      intent confidence is `low`; with no intent all scopes are forced to `null`.
- [ ] Score is recomputed from the findings that survive grounding AND the scope filter.
- [ ] Dropped findings land in `RunTrace.dropped` with reason `out_of_scope`; count persisted in
      `reviews.out_of_scope_dropped`; `findings.scope` persisted (migration 0016).
- [ ] OpenRouter intent request sends `provider: { require_parameters: true }`; other callers unchanged;
      an OpenRouter 404 "no endpoint" surfaces as `ExternalServiceError` (502) with a model-choice hint.
- [ ] `FEATURE_MODELS.review_intent` default = `openrouter / deepseek/deepseek-v4-flash` (server shared +
      client mirror).
- [ ] Logs / trace / pino never contain description, issue, plan or diff bodies, nor API keys: only refs
      (path, `#N`, external host), char/token counts, status.
- [ ] Client: `IntentCard` first on Overview (skeleton / empty+Derive / loaded / stale / error / missing
      key), "Out of scope" badge on kept `out` findings, "N out-of-scope findings hidden" line linking to the
      trace, trace drawer Intent section + `intent` prompt block.
- [ ] Specs written (T0); READMEs updated by doc-writer (T16).
- [ ] Per package green: reviewer-core `npm run typecheck && npm test`; server `pnpm typecheck && pnpm test
      && pnpm arch:check`; client `pnpm typecheck && pnpm test && pnpm lint && pnpm arch:check`;
      `./scripts/check-shared.sh`.

## 2. Scope

- In scope:
  - Shared contracts (Finding.scope, PrIntent, IntentSource, trace slot/fields, StructuredRequest flag,
    GitClient.readFileAt, feature-model default).
  - reviewer-core: intent prompt builder + schema, diff outline, confidence, intent prompt slot, scope
    filter, OpenRouter `require_parameters` option.
  - server: migration 0016, new `intent` module (routes/compose/service/repository/domain), executor
    wiring, git `readFileAt`, linked-issue parsing fix, persistence of scope + dropped count.
  - client: hooks, IntentCard, finding badge, hidden-count line, trace drawer section, Settings default.
  - Specs (T0) and README/doc updates (T16).
- Out of scope:
  - Intent in the CI runner (GitHub Action path through reviewer-core) — design §5.
  - Wiring the unused `platform/model-router.ts` (`TaskKind 'intent'`) — design §5.
  - Fetching external links (Jira, Notion, …) — recorded as `unresolved` only.
  - PR Brief (M5) composition; `PrBrief.intent` keeps its current shape.
  - e2e flow for the intent card — out of scope (user decision 2026-12-03).
  - Intent cost IS counted in the PR total (`totalPrCost`) — user decision 2026-12-03, task T10a.
  - Any change to the `INJECTION_GUARD` text or to grounding rules.

## 3. Context read

| Source | Key constraint / fact |
|---|---|
| `CLAUDE.md` | 4 packages, no workspace; shared is copied (edit server copy, `./scripts/check-shared.sh --fix`); reviewer-core consumed as TS source; API local-only, no auth |
| design doc (whole) | scope, sources, call sequence, migration 0016, contracts, API, prompt builder, UI, logging, risks |
| `server/INSIGHTS.md` (Codebase Patterns) | route → `compose.ts` → service → repository; cross-module only via `<m>/index.ts`; arch baseline `[]`, fix don't baseline |
| `server/INSIGHTS.md` (2026-11-27 services never get `db`) | repo is 2nd ctor arg; never spread the container (lazy getters `git`/`tokenizer`/`repoIntel` are dropped) |
| `server/INSIGHTS.md` (2026-11-28 completeStructured wrap) | non-`AppError` provider errors → `ExternalServiceError` (502) (`conventions/service.ts:178`) |
| `server/INSIGHTS.md` (2026-11-28 feature model) | other modules resolve feature models via `settings/index.ts` → `createFeatureModelResolver` |
| `server/INSIGHTS.md` (2026-11-24 cost) | `cost_usd` NULL = unknown, never coalesce to 0 |
| `server/INSIGHTS.md` (2026-11-28 MockGitClient) | mock `readFile` returns `''` for unknown paths, real throws → treat both as "missing" |
| `server/INSIGHTS.md` (2026-11-27 contracts) | grep `vendor/shared/contracts/` before inventing; same-named schema → TS2308 |
| `server/INSIGHTS.md` (Recurring: empty POST body) | empty body reaches validator as `null` → `z.preprocess((v) => v ?? {}, Schema)` (`reviews/routes.ts:21`) |
| `server/INSIGHTS.md` (2026-11-28 `:free` / strict json_schema) | OpenRouter strict json_schema behaviour varies by provider/endpoint |
| `server/INSIGHTS.md` (prettier) | do not run prettier on server files; hand-format, check `git diff --stat` |
| `server/AGENTS.md:22-35` | zod schemas on routes; `*.it.test.ts` for DB tests; new module → `modules/index.ts`; generate new migrations, never edit old |
| `reviewer-core/AGENTS.md:16-31` | no I/O; absent optional slots leave prompt unchanged; INJECTION_GUARD semantics and grounding/score rules are "do not touch without discussion" (decision recorded in spec) |
| `reviewer-core/INSIGHTS.md` | OpenRouter `:batch` 404s; `OpenRouterProvider` is the one sanctioned adapter in reviewer-core |
| `client/INSIGHTS.md` (2026-11-27 keys) | query keys only in `lib/hooks/keys.ts`; pages never call `useQueryClient`; `keys.test.ts` pins keys |
| `client/INSIGHTS.md` (2026-11-27 ApiError) | UI imports `ApiError` from `@/lib/api-error`, never `@/lib/api` |
| `client/INSIGHTS.md` (2026-11-27 shared values) | client may only `import type` from shared; mirror values locally (`lib/feature-models.ts`) |
| `client/INSIGHTS.md` (vitest dynamic paths, messages HMR, user-event) | filter tests by file name; reload after new message keys; use `userEvent.setup()` |
| `client/AGENTS.md:15-21` | data via hook → `apiFetch`; strings in `messages/`; prefer `@devdigest/ui` primitives |
| `server/src/db/schema/reviews.ts:9-55` | `reviews`, `findings`, `pr_intent(pr_id PK, intent, in_scope, out_of_scope)`; cost columns elsewhere are `doublePrecision` (`schema/runs.ts:33`) |
| `server/src/db/migrations/meta/_journal.json` | last migration `0015_optimal_cardiac` → next is 0016 |
| `server/src/vendor/shared/contracts/brief.ts:9-13` | `Intent {intent, in_scope, out_of_scope}` used by `PrBrief` (:116) |
| `server/src/vendor/shared/contracts/review-api.ts:15-61` | `FindingRecord = Finding.extend`, `ReviewRecord`, unused `PrIntentRecord = Intent.extend({pr_id})` |
| `server/src/vendor/shared/contracts/findings.ts:47-78` | `Finding` (nullish optional fields), `Review` is the LLM output schema |
| `server/src/vendor/shared/contracts/trace.ts:39-111` | `PromptAssembly`, `PromptSlot` enum, `RunTrace` (no `dropped`, no `intent` today) |
| `server/src/vendor/shared/contracts/platform.ts:43-79` | `FEATURE_MODELS`; `review_intent` default `openai/gpt-4.1` (:52-57); `IssueMeta`, `PrDetail.linked_issue` (:207-221) |
| `server/src/vendor/shared/adapters.ts:57-90,207-230` | `StructuredRequest` (no provider-routing field), `GitClient` (no ref-scoped read) |
| `reviewer-core/src/llm/openrouter.ts:59-116` | request body built inline; `session_id`/`usage` spread for openrouter only; errors propagate as SDK errors |
| `reviewer-core/src/llm/structured.ts:19-22` | `toJsonSchema` = `zodResponseFormat` (openai 4.104.0 installed) |
| `reviewer-core/node_modules/openai/_vendor/zod-to-json-schema/parsers/catch.js`, `nullable.js` | `ZodCatch` emits its inner schema; nullable enum → `anyOf:[{enum},{type:null}]` (to be confirmed by the T3 test) |
| `reviewer-core/src/prompt.ts:16-150` | `INJECTION_GUARD` (private const), `wrapUntrusted`, `PromptParts`, section order, `PromptAssembly` fields |
| `reviewer-core/src/review/run.ts:130-218` | promptParts, per-chunk `completeStructured`, `reduceReviews`, `groundFindings` (:197), score from `ground.kept` (:208) |
| `reviewer-core/src/review/reduce.ts:27-55` | `scoreFromFindings`; `reduceReviews` concatenates findings (no dedup) |
| `reviewer-core/src/grounding.ts:18-80` | `GroundingResult {kept, dropped:{finding, reason}}` |
| `reviewer-core/tsconfig.json` | `@devdigest/shared` resolves to `../server/src/vendor/shared` → shared edits come first |
| `server/src/modules/reviews/run-executor.ts:58-139,203-319` | diff loaded once (:101), "Diff ready" (:109), `reviewPullRequest` call, trace assembly, `promptTokens` |
| `server/src/modules/reviews/helpers.ts:40-115` | `findingRowToDto`, `reviewToDto`, `promptTokens` iterates `PromptSlot.options` (:110) |
| `server/src/modules/reviews/diff-loader.ts:15-47` | `loadDiff` takes `ReviewRepository` → not importable by another module (`onion-no-cross-module-internals`) |
| `server/src/modules/reviews/repository.ts:129-135`, `repository/pull.repo.ts:49-68` | `upsertIntent`/`getIntent` exist, no callers |
| `server/src/modules/reviews/compose.ts:5`, `src/app.ts:82` | `createReviewService(container)` used by routes and boot reaper |
| `server/src/modules/conventions/{service.ts:69-84,179-189; compose.ts:13-33}` | module-level in-flight lock pattern, 409, `callModel` → `ExternalServiceError` |
| `server/src/modules/conventions/routes.ts:17` | `ExtractBody = z.preprocess(v => v ?? {}, z.object({}).strict())` |
| `server/src/modules/settings/{index.ts,compose.ts:19}` | `createFeatureModelResolver(container)` |
| `server/src/modules/reviews/routes.ts:30-35` | per-route `config.rateLimit {max:10, '1 minute'}` |
| `server/src/platform/run-logger.ts:75-97` | `step` emits an `error` event on failure; `logFor` drops `data` |
| `server/src/platform/errors.ts` | `AppError(code,msg,status)`, `ConflictError` 409, `ExternalServiceError` 502, `ConfigError` 500 |
| `server/src/platform/container.ts:166-217` | `llm(id)` throws `ConfigError` when key missing; openrouter built from reviewer-core |
| `server/src/adapters/github/octokit.ts:91,126-136,351` | `resolveLinkedIssue` regex keyword optional → first `#N` anywhere |
| `server/src/adapters/git/simple-git.ts:181-276` | `clone` uses `--end-of-options`; `fetchPullHead` refspec `pull/<n>/head:pr-<n>` (no `+`), no callers; `readFile` realpath containment |
| `server/src/adapters/mocks.ts:89-106,260-294` | `structuredBySchema[schemaName]` fixtures validated by schema; `MockGitClient.readFile` → `''` |
| `server/.dependency-cruiser.cjs:79-89` | cross-module allowed only to `index|types|ports` and `_shared`; adapters may import a module's `domain` (:67) |
| `server/README.md` "Request & DI flow", "API map", "Review context" | targets for T16 |
| `TESTING.md` | typological tests; mocks from `adapters/mocks.ts`; `*.it.test.ts` = integration |
| `.claude/hooks/agent-guard.sh:76-79` | `pnpm exec`, `db:migrate` blocked for agents → verify with `pnpm vitest run …`; `db:generate` allowed |
| `client/src/lib/feature-models.ts:21-27` | mirrored `review_intent` default |
| `client/src/lib/hooks/{keys.ts,reviews.ts:125-137,233-243,conventions.ts}` | key factory; `useRunReview` invalidation; `useRunStateInvalidation`; mutation + `setQueryData` pattern |
| `client/src/app/repos/[repoId]/pulls/[number]/page.tsx:59-182` | `?tab`, `?trace=<runId>` opens `RunTraceDrawer`; `onRunDone` → `invalidateRunHistory` |
| `.../_components/OverviewTab/OverviewTab.tsx` | Overview renders only the description today |
| `.../_components/ReviewRunAccordion/ReviewRunAccordion.tsx:26-47` | per-run body (VerdictBanner + FindingsPanel); no trace link prop today |
| `.../_components/RunTraceDrawer/_components/TraceBody/TraceBody.tsx:76-111` | prompt slots rendered explicitly (new slot needs a `PromptBlock`) |
| `client/src/lib/api-error.ts` | `ApiError.code` available for branching |
| `client/src/app/settings/[section]/_components/SettingsView/constants.ts:5` | API keys settings section is `/settings/api-keys` |
| `docs/agent-prompts/README.md` | documents the user-message section order (becomes stale → T16) |
| `.claude/skills/pr-self-review/routing.json` | skill map used for every task's Skills line |
| `.claude/skills/onion-architecture/SKILL.md` (preloaded) | rings, compose.ts, no cross-module internals, pure domain, ports for I/O |
| `.claude/skills/onion-architecture/references/drizzle.md` §4 | repository owns `db.transaction`; external I/O outside tx |
| `.claude/skills/onion-architecture/references/layers-and-placement.md` §4 | cross-module via `index.ts`/`types.ts`/`ports.ts` or container |
| `.claude/skills/frontend-architecture/SKILL.md` (preloaded) | child used by one component → `<Parent>/_components/<Child>/`; hooks in `lib/hooks/<domain>.ts`; no `export *` |
| `.claude/skills/zod/SKILL.md` + `references/refine-catch.md`, `references/object-optional-vs-nullable.md` | `.catch()` for fault-tolerant parsing; nullable vs optional |
| `.claude/skills/security/SKILL.md` | A05 path traversal / command args; A06 rate-limit AI endpoints; A09 never log secrets; ASI01 untrusted prompt input |
| `.claude/skills/typescript-expert/SKILL.md` | strict types, no `any`, typecheck validation |
| `.claude/skills/fastify-best-practices/SKILL.md` | schema-first routes, inject-based tests |
| `.claude/skills/drizzle-orm-patterns/SKILL.md` | upsert / migration workflow via drizzle-kit generate |
| `.claude/skills/postgresql-table-design/SKILL.md` | NOT NULL where required; non-volatile defaults are cheap; TIMESTAMPTZ; JSONB for semi-structured |
| `.claude/skills/react-best-practices/SKILL.md` | derive don't store; data in hooks; `count > 0 &&`; aria-label on icon buttons |
| `.claude/skills/next-best-practices/SKILL.md` | `'use client'` boundaries (client uses HTTP-API model) |
| `.claude/skills/react-testing-library/SKILL.md` | 1–3 flow tests per component, `userEvent.setup()`, role queries |
| `.claude/skills/mermaid-diagram/SKILL.md` | ≤ ~20 nodes, labelled edges, sequence diagrams for API flows |

## 4. Affected modules & contracts

### Shared schemas (`server/src/vendor/shared/...`, then `./scripts/check-shared.sh --fix`) — CONTRACT CHANGE
- `contracts/findings.ts` — `Finding.scope`:
  ```ts
  scope: z.enum(['in', 'out']).nullable().catch(null)
    .describe('in = about what this PR sets out to change; out = pre-existing or unrelated to the stated intent; null = unsure or no intent given')
  ```
  Never `.optional()`. JSON schema must list `scope` in `required` with `anyOf:[enum,null]` (T3 test).
- `contracts/review-api.ts`:
  ```ts
  export const IntentConfidence = z.enum(['high', 'medium', 'low']);
  export const IntentSourceKind = z.enum(['title','description','issue','plan','spec','commits','outline','external']);
  export const IntentSource = z.object({
    kind: IntentSourceKind,
    ref: z.string().nullable(),        // '#12', 'docs/plans/x.md', external HOST only; never content
    chars: z.number().int(), tokens: z.number().int(),
    status: z.enum(['used', 'truncated', 'unresolved']),
  });
  export const PrIntent = PrIntentRecord.extend({
    head_sha: z.string(), derived_at: z.string(), confidence: IntentConfidence,
    sources: z.array(IntentSource), provider: z.string(), model: z.string(),
    stale: z.boolean(),                // head_sha !== pull_requests.head_sha
  });
  export const IntentDeriveInput = z.object({ force: z.boolean().optional() }).strict();
  // ReviewRecord gains:
  out_of_scope_dropped: z.number().int(),
  ```
  `Intent` (brief.ts) is unchanged; `intent` field is shown as the summary.
- `contracts/trace.ts`:
  - `PromptAssembly.intent: z.string().nullish()`; `PromptSlot` gains `'intent'`.
  - `RunTrace.intent: z.object({ derived_at, head_sha, provider, model, confidence: IntentConfidence-like enum,
    sources: z.array(z.object({ kind, ref, status })), cache: z.enum(['hit','derived']) }).nullish()`.
    (trace.ts must not import review-api.ts if that creates a cycle — define the small enums locally or in
    trace.ts and reuse from review-api; implementer picks the direction that keeps `index.ts` free of TS2308.)
  - `RunTrace.dropped: z.array(z.object({ finding: Finding, reason: z.string() })).optional()` — the audit
    trail (grounding + `out_of_scope`). Absent on older traces.
- `contracts/platform.ts` — `FEATURE_MODELS.review_intent`: `defaultProvider: 'openrouter'`,
  `defaultModel: 'deepseek/deepseek-v4-flash'`, description `'Cheap intent classifier: derives a PR’s intent and scope before review.'`
- `adapters.ts`:
  - `StructuredRequest.requireParameters?: boolean` — "OpenRouter only: route only to endpoints that support
    every request parameter (strict json_schema). Ignored by other providers."
  - `GitClient.readFileAt(repo: RepoRef, ref: string, path: string): Promise<string>`.

### API routes (new module `intent`)
- `GET /pulls/:id/intent` → 200 `PrIntent | null` (null = never derived). 404 PR not in workspace.
- `POST /pulls/:id/intent` body `IntentDeriveInput` (empty body = `{}`) → 200 `PrIntent`.
  - no `force` and stored intent fresh → returns stored (no LLM call); otherwise derives.
  - `force: true` → always derives. Joins an in-flight non-force derivation for the same `pr_id+head_sha`;
    409 `intent_in_progress` only if another manual `force` derivation is in flight.
  - 422 `llm_key_missing` (`details.provider`) when the resolved provider has no key; 502
    `external_service_error` on classifier failure (incl. OpenRouter 404 no-endpoint, with hint).
  - `config.rateLimit { max: 10, timeWindow: '1 minute' }`.
- `POST /pulls/:id/review` — unchanged shape; behaviour gains intent derivation + scope filter.
- `GET /pulls/:id/reviews` — `ReviewRecord.out_of_scope_dropped`, `FindingRecord.scope`.

### DB tables (migration 0016, `pnpm db:generate`) — DB MIGRATION
- `pr_intent` ADD: `head_sha text NOT NULL`, `derived_at timestamptz NOT NULL DEFAULT now()`,
  `confidence text NOT NULL`, `sources jsonb NOT NULL DEFAULT '[]'`, `prompt_tokens jsonb NOT NULL DEFAULT '{}'`,
  `provider text NOT NULL`, `model text NOT NULL`, `tokens_in integer NOT NULL DEFAULT 0`,
  `tokens_out integer NOT NULL DEFAULT 0`, `cost_usd double precision` (NULL = unknown; last derivation),
  `cost_usd_total double precision` (NULL = no known cost yet; sum of the known `cost_usd` of EVERY derivation of
  this PR, re-derivations included — `pr_intent` is upserted, so without it earlier spend would be lost).
  Migration starts with `DELETE FROM "pr_intent";` (derived cache; `upsertIntent` has no callers, so the table
  is empty — the delete only guards the NOT NULL adds).
- `findings` ADD `scope text` (NULL; values `in|out`, TS enum via `text(..., { enum })`, no DB CHECK — repo convention).
- `reviews` ADD `out_of_scope_dropped integer NOT NULL DEFAULT 0`.

### Client
- `lib/hooks/intent.ts` (new): `usePrIntent(prId)`, `useDeriveIntent(prId)`; `queryKeys.prIntent`.
- `OverviewTab/_components/IntentCard/` (new); `OverviewTab` gets `prId`.
- `FindingCard` badge; `ReviewRunAccordion` hidden-count line + `onOpenTrace`; `FindingsTab` passes it.
- `RunTraceDrawer`: `_components/IntentSection/` (new), `intent` `PromptBlock`, `PROMPT_COLORS.intent`.
- `lib/feature-models.ts` default; `messages/en/prReview.json` `intent.*`, `trace.intent*`, badge/line keys.

## 5. Tasks

### T0 [docs] Write the three specs
- Files: `server/specs/m3-intent.md` (new), `reviewer-core/specs/m3-intent-prompt.md` (new),
  `client/specs/m3-intent-card.md` (new)
- Change: copy the drafts from §10 (decisions included: safe filter, low-confidence skip, no-intent →
  scope null, score recompute, intent cost counted in `totalPrCost` via `pr_intent.cost_usd_total`).
- Skills: — (markdown; `routing.json` excludes `**/*.md`)
- Depends on: —
- Acceptance: three files exist with Goal · Scope/Non-goals · Behaviour · Acceptance · Open questions;
  the security-critical note for the scope filter is present in server and reviewer-core specs.
- Verify: `ls server/specs/m3-intent.md reviewer-core/specs/m3-intent-prompt.md client/specs/m3-intent-card.md`

### T1 [shared] Contracts for intent, scope, trace, routing flag, readFileAt — CONTRACT CHANGE
- Files: `server/src/vendor/shared/contracts/findings.ts`, `contracts/review-api.ts`, `contracts/trace.ts`,
  `contracts/platform.ts`, `adapters.ts` (all edit); `client/src/vendor/shared/**` via script only.
- Change: everything listed in §4 "Shared schemas". Grep `contracts/` for name clashes first
  (INSIGHTS TS2308). Then `./scripts/check-shared.sh --fix`.
- Skills: zod, typescript-expert
- Depends on: T0
- Acceptance: copies identical; `Finding.scope` is `.nullable().catch(null)` (no `.optional()`);
  `PromptSlot.options` includes `intent`. Expected: server/client/reviewer-core typecheck go red where
  `Finding` literals lack `scope` / `GitClient` impls lack `readFileAt`; T2–T5, T7, T9, T12–T14 fix them.
- Verify: `./scripts/check-shared.sh --fix && ./scripts/check-shared.sh`

### T2 [reviewer-core] OpenRouter `require_parameters` option
- Files: `reviewer-core/src/llm/openrouter.ts` (edit), `reviewer-core/test/openrouter-structured.test.ts` (new)
- Change: in `completeStructured`, when `this.id === 'openrouter' && req.requireParameters`, spread
  `provider: { require_parameters: true }` into the body (same pattern as `session_id`, `:80`). No change
  for other requests. Do not catch errors here (callers own error mapping).
- Skills: typescript-expert, security
- Depends on: T1
- Acceptance: stubbed `fetch` test: body contains `provider.require_parameters === true` only with the flag;
  absent otherwise and for `id: 'openai'`.
- Verify: `cd reviewer-core && npm test -- openrouter-structured && npm run typecheck`

### T3 [reviewer-core] Intent classifier building blocks (pure)
- Files: `reviewer-core/src/intent/schema.ts`, `src/intent/prompt.ts`, `src/intent/outline.ts`,
  `src/intent/confidence.ts`, `src/intent/index.ts` (new); `src/prompt.ts` (edit: export the existing
  `INJECTION_GUARD` constant WITHOUT changing its text); `src/index.ts` (edit: export the intent API);
  tests `test/intent.test.ts`, `test/structured-scope.test.ts` (new)
- Change:
  - `IntentResult` (zod): `summary: string`, `in_scope: string[]`, `out_of_scope: string[]`,
    `confidence: IntentConfidence`, `confidence_note: string`. No `.max()` in the LLM schema (strict
    json_schema support for maxLength/maxItems differs by provider); `INTENT_SCHEMA_NAME = 'Intent'`.
  - `clampIntent(result)` pure: summary ≤ 300 chars, ≤ 7 items per list, each ≤ 200 chars, trims empties.
  - `buildIntentPrompt(input)` → `ChatMessage[]`: trusted system constant `INTENT_SYSTEM_PROMPT` (task,
    output rules, caps, "intent never lowers severity") + `INJECTION_GUARD`; user message = one
    `wrapUntrusted(<kind>[-ref], text)` block per source (title, description, issues, plans/specs, commits,
    outline). Input type carries already-capped texts; no I/O.
  - `diffOutline(diff, caps)` → lines `path (+a/-d)` + `@@ -a,b +c,d @@` per hunk; never hunk bodies;
    file/hunk caps.
  - `computeConfidence(sources, descriptionText)` → `high` (meaningful description + used issue(strong)/plan/spec),
    `medium` (meaningful description only), `low` (else); any `unresolved` plan/spec/external caps at `medium`.
    `finalConfidence(deterministic, model)` = the lower of the two (model can only lower).
  - `structured-scope.test.ts`: `console.log(JSON.stringify(...))` of the `scope` property from
    `toJsonSchema(Review,'Review')` and of `toJsonSchema(IntentResult,'Intent')`; assert `scope` is in the
    finding's `required` and its schema is `anyOf:[{type:'string',enum:['in','out']},{type:'null'}]`;
    `parseWithRepair(Review, …)` with missing / `"maybe"` scope → ok, `scope === null`.
- Skills: typescript-expert, security, zod
- Depends on: T1
- Acceptance: all exports reachable from `@devdigest/reviewer-core`; tests prove: every source is inside
  `<untrusted>`; a `</untrusted>` in a source is neutralised; outline contains no `+`/`-` body lines;
  confidence table; clamp limits; INJECTION_GUARD string unchanged (pin the exact text in a test).
- Verify: `cd reviewer-core && npm test -- intent structured-scope && npm run typecheck`

### T4 [reviewer-core] Intent slot in the reviewer prompt
- Files: `reviewer-core/src/prompt.ts` (edit), `reviewer-core/test/prompt.test.ts` (edit)
- Change: `PromptParts.intent?: ReviewIntent` (`{summary, in_scope, out_of_scope, confidence}`, type exported
  from `src/intent/index.ts`). When present, push after `## PR description`:
  `## PR intent (derived, untrusted)` + trusted instruction line (label each finding's `scope`: in / out /
  null; scope never changes severity; report real defects regardless) + `wrapUntrusted('pr-intent', rendered)`.
  `assembly.intent` = the section text (null when absent). Absent → `userSections` identical to today.
- Skills: typescript-expert, security
- Depends on: T3
- Acceptance: intent section ordered after description and before skills; no-intent output byte-equal to a
  call without the field; system message equals `${system}\n\n${INJECTION_GUARD}` with the pinned guard text.
- Verify: `cd reviewer-core && npm test -- prompt && npm run typecheck`

### T5 [reviewer-core] Safe scope filter + wiring in `reviewPullRequest`
- Files: `reviewer-core/src/review/scope.ts` (new), `src/review/run.ts` (edit), `src/index.ts` (edit),
  `test/scope.test.ts` (new), `test/run.test.ts` (edit), `test/to-review.test.ts` (edit if `Finding`
  literals need `scope`)
- Change:
  - `applyScopeFilter(findings)` → `{ kept, dropped: {finding, reason: 'out_of_scope'}[] }`: keep `in`/`null`,
    keep `out` with CRITICAL or category ∈ {security, bug}; drop `out` WARNING/SUGGESTION; if ≥1 `out` existed
    and none survived, re-keep the most serious dropped one (severity rank, then confidence desc, then
    original order). Pure, order-preserving.
  - `ReviewInput.intent?: ReviewIntent` → passed into `promptParts` (every chunk in map-reduce).
  - After `groundFindings` (`run.ts:197`): no intent → map kept findings to `scope: null`; intent with
    confidence `low` → no filtering (labels kept); otherwise `applyScopeFilter(ground.kept)`.
  - Score from the final kept set (`scoreFromFindings`), `dropped` = grounding + scope entries,
    new `ReviewOutcome.outOfScopeDropped: number`. Emit one event `Scope filter: dropped N out-of-scope
    finding(s)` with titles only (same style as grounding, `run.ts:200`).
- Skills: typescript-expert, security
- Depends on: T4
- Acceptance: unit table: out CRITICAL kept; out security/bug WARNING kept; out WARNING dropped; all-out-dropped
  → one most serious kept; low confidence → nothing dropped; no intent → all scope null; map-reduce partials
  keep `scope` through `reduceReviews`; score excludes dropped findings.
- Verify: `cd reviewer-core && npm test && npm run typecheck`

### T6 [server] Schema + migration 0016 — DB MIGRATION
- Files: `server/src/db/schema/reviews.ts` (edit), `server/src/db/migrations/0016_*.sql` + `meta/*` (new,
  generated)
- Change: columns from §4 "DB tables" (incl. `cost_usd_total`); `findings.scope: text('scope', { enum: ['in','out'] })`;
  `reviews.outOfScopeDropped`; `pr_intent` columns with `$type<IntentSource[]>()` / `$type<Record<string,number>>()`.
  Run `pnpm db:generate`, then prepend `DELETE FROM "pr_intent";--> statement-breakpoint` to the new SQL
  (new file, not an existing migration). Do not run `db:migrate` (agent-guard blocks it; integration tests
  migrate their own containers).
- Skills: onion-architecture, typescript-expert, security, drizzle-orm-patterns, postgresql-table-design
- Depends on: T1
- Acceptance: one new migration 0016 with only these ALTERs (+ the DELETE); journal has idx 16; no edits to
  0000–0015.
- Verify: `cd server && pnpm typecheck` (expect remaining errors only in files fixed by T7/T9), `git diff --stat src/db/migrations`

### T7 [server] Persist scope + dropped count; move diff loader to `_shared`; drop intent from reviews repo
- Files: `server/src/modules/_shared/diff-loader.ts` (new, moved from `reviews/diff-loader.ts` with a narrow
  `getPrFiles(prId)` dependency instead of `ReviewRepository`), `reviews/diff-loader.ts` (delete or thin
  re-export), `reviews/run-executor.ts` (import path only), `reviews/repository/review.repo.ts`,
  `reviews/repository.ts`, `reviews/repository/pull.repo.ts`, `reviews/helpers.ts` (edit);
  tests `server/test/reviews-helpers.test.ts`, `server/test/contracts.test.ts`, `server/test/grounding.test.ts`,
  `server/test/adapters.test.ts` (edit: `scope` in Finding literals)
- Change: `insertFindings` writes `scope`; `insertReview` takes `outOfScopeDropped`; `findingRowToDto` maps
  scope via a safe enum parse → `'in'|'out'|null`; `ReviewDto`/`reviewToDto` add `out_of_scope_dropped`;
  remove `upsertIntent`/`getIntent` from `ReviewRepository` and `pull.repo.ts` (moved to intent module in T10).
- Skills: onion-architecture, typescript-expert, security, drizzle-orm-patterns
- Depends on: T5, T6
- Acceptance: `GET /pulls/:id/reviews` response validates against `ReviewRecord` with the new fields; no
  module imports `reviews/diff-loader` from outside `reviews`.
- Verify: `cd server && pnpm vitest run reviews-helpers contracts grounding adapters && pnpm arch:check`

### T8 [server] Reference parsing (pure domain) + linked-issue fix
- Files: `server/src/modules/intent/domain/refs.ts` (new), `server/src/modules/intent/constants.ts` (new),
  `server/src/adapters/github/octokit.ts` (edit `resolveLinkedIssue`), `server/test/intent-refs.test.ts` (new)
- Change:
  - `parseIssueRefs(body)` → `{ strong: number[] (≤3, closes|closed|close|fixes|fixed|fix|resolves|resolved|resolve #N), weak: number|null (first bare #N only if no strong) }`.
  - `parseDocRefs(body, { owner, name })` → `{ docs: {kind:'plan'|'spec', path}[] (≤3), external: string[] (hosts) }`.
    Accept relative paths and same-repo `https://github.com/<owner>/<name>/blob/<ref>/<path>` URLs; allowlist
    `docs/plans/*.md`, `<dir>/specs/*.md`, `e2e/docs/specs/*.md`; reject `..`, leading `/` or `-`, `\`, NUL, `:`,
    non-`.md`, chars outside `[A-Za-z0-9._/-]`, length > 200. Other URLs → host only (never full URL).
  - Constants: caps (3 issues, 3 docs, 8 000 chars per doc/issue, description cap, commits cap, outline caps,
    max tokens, temperature, in-flight key format).
  - Octokit `resolveLinkedIssue`: first strong ref else the weak one (adapters may import a module `domain`,
    `.dependency-cruiser.cjs:67`).
- Skills: onion-architecture, typescript-expert, security
- Depends on: T1
- Acceptance: table tests incl. `../../etc/passwd.md`, `docs/plans/../x.md`, `-flag.md`, other-repo blob URL,
  URL with query token → host only; `#12 closes #34` → strong `[34]`.
- Verify: `cd server && pnpm vitest run intent-refs && pnpm arch:check`

### T9 [server] `GitClient.readFileAt` + PR head refspec + mock
- Files: `server/src/adapters/git/simple-git.ts`, `server/src/adapters/mocks.ts`,
  `server/test/git-adapter-safety.test.ts` (edit)
- Change:
  - `readFileAt(repo, ref, path)`: validate `ref` (`^pr-\d+$` or 40-hex sha) and `path` (same allowlist
    checks as T8, defence in depth); size guard via `git cat-file -s` (reject > 256 KB); then
    `git show --end-of-options <ref>:<path>` (same `--end-of-options` style as `clone`). Symlink blobs are
    returned as link text, never followed.
  - `fetchPullHead`: refspec `+pull/<n>/head:pr-<n>` so a force-pushed PR still updates the local ref
    (read-only mirror; method currently has no callers).
  - `MockGitClient`: `filesAt?: Record<string,string>` option; `readFileAt` returns it or `''`.
- Skills: onion-architecture, typescript-expert, security, zod (mocks.ts imports zod)
- Depends on: T1
- Acceptance: unit tests reject bad refs/paths before any git call; existing safety tests still pass.
- Verify: `cd server && pnpm vitest run git-adapter-safety && pnpm typecheck`

### T10 [server] `intent` module: repository, service, routes, compose, index
- Files (all new unless noted): `server/src/modules/intent/{repository.ts, service.ts, compose.ts, index.ts,
  routes.ts, helpers.ts}`, `server/src/modules/index.ts` (edit: register `intent`),
  `server/test/intent.it.test.ts` (new)
- Change:
  - Repository: workspace-scoped `getPull`, `getRepo`, `listCommits(prId)`, `getPrFiles(prId)`,
    `getIntent(prId)` → mapped `StoredIntent`, `upsertIntent(prId, values)` (single upsert). Returns mapped
    types, no `$inferSelect` in responses.
  - Service (`IntentDeps`: `llm(provider)`, `git: () => GitClient`, `github: () => Promise<GitHubClient>`,
    `resolveModel`, `countTokens(text)`, `inFlight: Map<string, {promise, force}>`, `log`; repo as 2nd ctor arg):
    - `get(ws, prId)` → `PrIntent | null` with `stale`.
    - `derive(ws, prId, {force})` → loads pull/repo/commits, diff via `_shared/diff-loader`, then the shared
      core; 409 `intent_in_progress` per §4.
    - `getOrDerive(ws, pull, repo, diff)` → `{ intent: PrIntent, cache: 'hit'|'derived' }`; fresh = stored
      `head_sha === pull.headSha`; in-flight key `${pull.id}:${pull.headSha}`.
    - Core: gather sources (description from DB; issues via `github().getIssue` — failure → `unresolved`;
      docs via `git().fetchPullHead` + `readFileAt(..., 'pr-<n>', path)` only if `repo.clonePath` — failure,
      `''` or throw → `unresolved`; external hosts → `unresolved`; commits; `diffOutline`), cap texts, count
      tokens per source, `resolveModel(ws,'review_intent')`, `llm(provider)` (missing key `ConfigError` →
      `AppError('llm_key_missing', …, 422, {provider})`), `completeStructured({ schema: IntentResult,
      schemaName: INTENT_SCHEMA_NAME, requireParameters: true, temperature, maxTokens })` wrapped like
      `conventions/service.ts:179` (status 404 → hint "no endpoint for strict structured output; pick another
      model in Settings → Models"), `clampIntent`, `finalConfidence`, upsert (`cost_usd_total` = previous total + new known `cost_usd`; a NULL new
      cost leaves the total unchanged; first known cost starts it — single SQL upsert, no read-modify-write race),
      pino log (refs/tokens/cost only).
  - Routes: `GET`/`POST /pulls/:id/intent` with `IdParams`, `z.preprocess(v => v ?? {}, IntentDeriveInput)`,
    response schemas `PrIntent.nullable()` / `PrIntent`, POST rate limit `{max:10,'1 minute'}`.
  - Compose: module-level `inFlight` map; `createIntentService(container, log)` with explicit getters
    (no container spread); `index.ts` exports `createIntentService` + `type IntentService`.
- Skills: onion-architecture, typescript-expert, security, fastify-best-practices, drizzle-orm-patterns, zod
- Depends on: T3, T7, T8, T9
- Acceptance (`intent.it.test.ts`, MockLLMProvider `structuredBySchema.Intent`, MockGitClient `filesAt`,
  MockGitHubClient with an issue): GET null → POST derives with sources description/issue/plan/commits/outline;
  second POST without force → no new LLM call; PR `head_sha` changed → GET `stale: true`; force POST derives
  again; other-workspace PR → 404; mock throwing → 502; provider without key → 422 `llm_key_missing`;
  two concurrent force POSTs → one 409; LLM request has `requireParameters: true`; pino/log captures and the
  stored `sources` contain no description/issue/plan text.
- Verify: `cd server && pnpm vitest run intent && pnpm arch:check && pnpm typecheck`

### T10a [server] PR total cost includes intent derivations (user decision 2026-12-03)
- Files: `server/src/modules/pulls/repository.ts` (edit: `listRunCosts` — or a sibling `listIntentCosts(prIds)` —
  also returns one `RunCostRow { prId, costUsd: pr_intent.cost_usd_total }` per PR with an intent row,
  workspace-scoped via `pull_requests`), `server/src/modules/pulls/status.ts` (doc comment of `totalPrCost`:
  "runs + intent derivations"; the function itself stays pure and unchanged), `server/test/` pulls cost tests (edit).
- Change: `withRollups` (`pulls/service.ts:113`) feeds run rows AND intent rows into `totalPrCost`. NULL-vs-0
  rule unchanged (`server/INSIGHTS.md` 2026-11-24/25): NULL intent total adds nothing and never turns a known
  sum into 0; a PR with only an intent cost shows that cost. No import of the `intent` module (reads the table
  through the pulls repository, like other rollups).
- Skills: onion-architecture, typescript-expert, security, drizzle-orm-patterns
- Depends on: T6, T10
- Acceptance: PR with runs $0.010 + intent total $0.002 → `cost_usd` 0.012; runs only NULL + intent $0.002 →
  0.002; intent total NULL + runs $0.010 → 0.010; two re-derivations ($0.001 each) → total includes both;
  other-workspace intent rows never counted.
- Verify: `cd server && pnpm vitest run pulls && pnpm typecheck && pnpm arch:check`

### T11 [server] Review executor: derive intent, pass to engine, persist + trace
- Files: `server/src/modules/reviews/run-executor.ts`, `reviews/service.ts`, `reviews/compose.ts`,
  `server/src/app.ts` (edit: pass a logger to `createReviewService` for the reaper), `server/test/reviews.it.test.ts` (edit)
- Change:
  - `ReviewServiceDeps`/executor gain `intent: Pick<IntentService, 'getOrDerive'>`, built in
    `reviews/compose.ts` from `../intent/index.js` (container Pick adds `db`, `github`).
  - After "Diff ready" (`run-executor.ts:109`): explicit `runLog.tool('Deriving intent…')`; success →
    `runLog.result('Intent ready (confidence …, cache …)', data)` with `{provider, model, sources:[{kind,ref,tokens,status}], prompt_tokens, total_estimate, confidence, cache}`;
    failure → `runLog.info('Intent unavailable — reviewing without intent: <msg>')` (not `step`, which emits an
    error event; not `failAll`).
  - `reviewPullRequest({ ..., intent })` with `ReviewIntent` from the record; `insertReview({ outOfScopeDropped })`;
    trace: `intent` block (or null), `dropped: outcome.dropped`, `prompt_tokens` gets `intent` automatically.
  - Pino run-level log keeps counts only (no finding bodies).
- Skills: onion-architecture, typescript-expert, security, fastify-best-practices (app.ts)
- Depends on: T5, T10
- Acceptance (`reviews.it.test.ts`): with an `Intent` fixture + a Review fixture containing out-WARNING,
  out-CRITICAL and in findings → WARNING not persisted, `reviews.out_of_scope_dropped = 1`, `findings.scope`
  stored, trace `dropped[].reason === 'out_of_scope'`, `prompt_assembly.intent` set, `prompt_tokens.intent > 0`;
  classifier throwing → run `done` without intent, Live Log has the warning line, `trace.intent == null`;
  second review with unchanged `head_sha` → cache `hit` (no 2nd Intent call); changed `head_sha` → re-derived;
  `trace.log` and `trace.intent` contain no PR body text.
- Verify: `cd server && pnpm test && pnpm typecheck && pnpm arch:check`

### T12 [client] Feature-model default, intent hooks, keys, invalidation
- Files: `client/src/lib/feature-models.ts`, `client/src/lib/hooks/keys.ts`, `client/src/lib/hooks/intent.ts`
  (new), `client/src/lib/hooks/reviews.ts`, `client/src/lib/hooks/index.ts` (explicit names, no `export *`),
  `client/src/lib/hooks/keys.test.ts` (edit)
- Change: mirror the new default/description; `queryKeys.prIntent(prId) = ["pr-intent", prId]`;
  `usePrIntent` (GET, `enabled: !!prId`), `useDeriveIntent(prId)` (POST `{force}`, `onSuccess` →
  `setQueryData`); `useRunReview` and `useRunStateInvalidation().invalidateRunHistory` also invalidate
  `prIntent` (intent may be derived during a run).
- Skills: frontend-architecture, security, react-best-practices, react-testing-library (keys.test.ts)
- Depends on: T1
- Acceptance: `keys.test.ts` pins `["pr-intent", id]`; no component imports `lib/api.ts`.
- Verify: `cd client && pnpm vitest run keys && pnpm typecheck`

### T13 [client] IntentCard on Overview
- Files: `client/src/app/repos/[repoId]/pulls/[number]/_components/OverviewTab/_components/IntentCard/{IntentCard.tsx, index.ts, styles.ts, helpers.ts, IntentCard.test.tsx}` (new),
  `OverviewTab/OverviewTab.tsx` (edit: `prId` prop, card first), `[number]/page.tsx` (edit: pass `prId`),
  `client/messages/en/prReview.json` (edit: `intent.*`)
- Change: card = summary quote, IN SCOPE ✓ / OUT OF SCOPE ✕ columns, confidence badge, source chips
  (description, `issue #N`, plan/spec path, `unresolved` marked), `stale` badge, Re-derive button
  (`force: true`, pending state). States: Skeleton, empty (Derive → `{}`), error (`ApiError` from
  `@/lib/api-error`; `code === 'llm_key_missing'` → "Add a <provider> key in Settings" link to
  `/settings/api-keys`). Pure mapping (chip label, confidence colour) in `helpers.ts`. Strings only via
  `messages`. Text rendered as React text (no `dangerouslySetInnerHTML`).
  Placement deviation: nested under `OverviewTab/_components/` (single consumer, frontend-architecture §2)
  instead of the design's `PR/_components/IntentCard/`.
- Skills: frontend-architecture, security, react-best-practices, next-best-practices, react-testing-library
- Depends on: T12
- Acceptance: tests (mocked `@/lib/hooks/intent`): loading → skeleton; null → Derive calls mutate with `{}`;
  loaded + stale → badge + Re-derive calls `{force:true}`; `llm_key_missing` error → settings hint with
  link to `/settings/api-keys`.
- Verify: `cd client && pnpm vitest run IntentCard && pnpm typecheck && pnpm lint && pnpm arch:check`

### T14 [client] Scope badge, hidden-count line, trace drawer Intent section
- Files: `.../[number]/_components/FindingCard/{FindingCard.tsx, FindingCard.test.tsx}`,
  `.../ReviewRunAccordion/ReviewRunAccordion.tsx`, `.../FindingsTab/FindingsTab.tsx` (pass `onOpenTrace`),
  `.../RunTraceDrawer/_components/IntentSection/{IntentSection.tsx, index.ts}` (new),
  `.../RunTraceDrawer/_components/TraceBody/TraceBody.tsx`, `.../RunTraceDrawer/constants.ts`
  (`PROMPT_COLORS.intent`), `.../RunTraceDrawer/RunTraceDrawer.test.tsx`, `client/messages/en/prReview.json`;
  test fixtures with `FindingRecord`/`ReviewRecord` literals (`FindingsPanel.test.tsx`, `PrFindingsCell.test.tsx`,
  `RunHistory.test.tsx`) get `scope` / `out_of_scope_dropped`
- Change: badge "Out of scope" when `f.scope === 'out'`; accordion line "N out-of-scope finding(s) hidden"
  when `review.out_of_scope_dropped > 0` with a link button → `onOpenTrace(review.run_id)`; trace: `PromptBlock`
  for `prompt_assembly.intent` + Intent section (provider/model, confidence, sources with status, cache,
  list of `dropped` where `reason === 'out_of_scope'`: severity, title, file:line).
- Skills: frontend-architecture, security, react-best-practices, next-best-practices, react-testing-library
- Depends on: T12
- Acceptance: FindingCard test shows the badge for `scope:'out'` only; RunTraceDrawer test renders the Intent
  section and the out-of-scope list from a trace fixture; `0` never rendered as text (`count > 0 &&`).
- Verify: `cd client && pnpm test && pnpm typecheck && pnpm lint && pnpm arch:check`

### T15 [all] Final package checks + manual end-to-end
- Files: — (no edits unless a check fails)
- Change: run all package checks; manual run per design "Verification": `./scripts/dev.sh`, import a PR whose
  body links `docs/plans/*.md` and `closes #N`, open Overview → card with plan source → run a review → trace
  shows the `intent` slot and any `out_of_scope` drops. Also confirm OpenRouter accepts the `Intent` and
  `Review` schemas with `require_parameters` for `deepseek/deepseek-v4-flash` (one live derivation; needs the
  user's OpenRouter key — the user runs this step).
- Skills: —
- Depends on: T11, T13, T14
- Acceptance: all checks green; manual flow observed by the user.
- Verify: `cd reviewer-core && npm run typecheck && npm test`; `cd server && pnpm typecheck && pnpm test && pnpm arch:check`;
  `cd client && pnpm typecheck && pnpm test && pnpm lint && pnpm arch:check`; `./scripts/check-shared.sh`

### T16 [docs] doc-writer: READMEs
- Files: `server/README.md` (API map: `intent` module node `/pulls/:id/intent (GET · POST)`; Review context:
  intent derivation + cache by head_sha, safe scope filter, failure → review without intent; optional
  sequence diagram of review-time derivation), `reviewer-core/README.md` (intent slot, `buildIntentPrompt`,
  `applyScopeFilter`, `requireParameters`), `docs/agent-prompts/README.md` (user-message section order gains
  `## PR intent (derived, untrusted)`; findings carry `scope`)
- Change: documentation only, executed by the doc-writer agent after implementation and reviews.
- Skills: mermaid-diagram
- Depends on: T15
- Acceptance: docs match the implemented routes/behaviour; diagrams ≤ ~20 nodes, labelled edges.
- Verify: `git diff --stat server/README.md reviewer-core/README.md docs/agent-prompts/README.md`

## 6. Order & dependencies

T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7 → (T8, T9) → T10 → T10a → T11 → T12 → (T13, T14) → T15 → T16

(reviewer-core and shared first, then server, then client, then docs. T8/T9/T12 depend only on T1 and may
run earlier if convenient, but keep the stated order to limit red typechecks.)

## 7. Test plan

- reviewer-core: `test/openrouter-structured.test.ts` (T2), `test/intent.test.ts` + `test/structured-scope.test.ts`
  (T3, schema print + scope parse), `test/prompt.test.ts` (T4, guard pinned, intent section, no-intent identity),
  `test/scope.test.ts` + `test/run.test.ts` (T5).
- server unit: `test/intent-refs.test.ts` (T8), `test/git-adapter-safety.test.ts` (T9), updated
  `reviews-helpers`, `contracts`, `grounding`, `adapters` (T7).
- server integration: `test/intent.it.test.ts` (T10), `test/reviews.it.test.ts` (T11).
- client: `keys.test.ts` (T12), `IntentCard.test.tsx` (T13), `FindingCard.test.tsx`, `RunTraceDrawer.test.tsx`,
  fixture updates (T14).
- Final checks per touched package (T15): typecheck, test, arch:check (+ client lint),
  `./scripts/check-shared.sh`. e2e: no new flow (user decision); `server/test` pulls cost tests cover T10a.

## 8. Risks, assumptions, open questions

1. **Filter safety (security-critical).** A wrong or injected intent could hide valid findings. Mitigations:
   CRITICAL and security/bug never dropped; "most serious one" signal; low-confidence skip; no-intent → no
   filter; drops visible in trace + UI count; guard unchanged. Flag for `/pr-self-review` and security review.
2. **Strict json_schema + nullable scope.** Provider/endpoint support varies (INSIGHTS 2026-11-28). The T3 test
   pins the emitted schema; Zod `.catch(null)` keeps parsing tolerant. Live acceptance is the user's T15 step.
   Assumption (verified in vendored converter source, to be confirmed by the T3 test): `ZodCatch` emits its
   inner schema and openai strict mode keeps `scope` required.
3. **`require_parameters` may make a model unusable** (no endpoint supports strict json_schema) → OpenRouter
   404 → 502 with hint for manual POST; for reviews, the warning path keeps the review running.
4. **`Finding.scope` is a required key in the inferred TS type** → every `Finding`/`FindingRecord` literal in
   tests across three packages needs `scope` (listed in T5, T7, T14). Fixtures parsed at runtime are fine
   thanks to `.catch(null)`.
5. **Migration NOT NULL adds on `pr_intent`** assume the table is empty (no caller of `upsertIntent`, seed has no
   intent rows — verified by grep); the migration's leading `DELETE` makes it safe regardless. Deviation from the
   design's all-nullable list, per postgresql-table-design "NOT NULL where required".
6. **`cost_usd` type**: `double precision` (matches `agent_runs.cost_usd`, `schema/runs.ts:33`) instead of the
   design's `numeric`.
7. **`RunTrace.intent.stale` replaced by `cache: hit|derived`**: at review time the intent is always fresh (a
   failed re-derivation means no intent, per decision 2), so `stale` would always be false.
8. **Diff loader moves to `modules/_shared/`** (design said "reuse `diff-loader.ts`"): direct import from
   `reviews/` would break `onion-no-cross-module-internals`.
9. **`fetchPullHead` refspec gets `+`** to survive force-pushes; assumption: no other caller (grep shows none).
10. **Cost of derivation** per new head SHA; intent repeated in every map-reduce chunk. Kept short by caps.
11. **e2e drift**: no new e2e flow (user decision 2026-12-03). An extra card on Overview could still affect
    existing `e2e/specs/02-*`/`04-*` text lookups — the implementer checks those flows' selectors by reading them
    (no run) and reports a likely break under "Notes for reviewers".
14. **Intent cost in PR total** (user decision 2026-12-03): counted via cumulative `pr_intent.cost_usd_total`
    (T6, T10, T10a). The per-run trace and `agent_runs` are unchanged; intent spend is a PR-level cost.
12. **`confidence_note`** is requested from the model but not persisted (no column); it only helps the model.
13. **`IntentCard` placement** under `OverviewTab/_components/` instead of the design's PR-level `_components/`
    (frontend-architecture: single consumer → nest).

## 9. Notes for architecture & security reviewers

- New module `intent` (routes → compose → service → repository, pure `domain/refs.ts`); reviews → intent only via
  `intent/index.ts`, wired in `reviews/compose.ts`; adapter `octokit.ts` imports `modules/intent/domain/refs.ts`
  (allowed by `.dependency-cruiser.cjs:67`). `_shared/diff-loader.ts` imports `adapters/git/diff-parser.js`
  (same as today's `reviews/diff-loader.ts`).
- New inputs: `POST /pulls/:id/intent` (`{force?}`), rate-limited; workspace scoping on every query.
- File read at PR head: path allowlist + traversal rejection in domain AND adapter; `--end-of-options`; ref
  validated; size cap; symlinks not followed (blob read).
- Prompt inputs (all untrusted, `wrapUntrusted`): PR title/body, issue title/body, plan/spec contents, commit
  messages, diff outline (paths + hunk headers only); derived intent in the reviewer prompt is untrusted too.
  `INJECTION_GUARD` text unchanged (pinned by test).
- Scope filter can suppress findings (see §8.1) — security-critical, recorded in specs.
- Logging: no bodies/keys; external links logged as host only; dropped findings only in `RunTrace.dropped`
  (local DB), events/pino carry titles/counts only.
- UI renders intent and finding text as React text nodes (no HTML injection).

## 10. Spec drafts

### 10.1 `server/specs/m3-intent.md`

```md
# M3 — Intent Layer (server)

## Goal
Know why a PR exists before reviewing it. Derive `{summary, in_scope, out_of_scope}` once per PR head,
store it, show it, feed it to every reviewer as untrusted context, and use it to hide low-value
out-of-scope remarks without ever hiding serious defects.

## Scope / Non-goals
- In: `intent` module (GET/POST `/pulls/:id/intent`), derivation on review, `pr_intent` cache by head SHA,
  `findings.scope`, `reviews.out_of_scope_dropped`, trace `intent` + `dropped`.
- Out: CI runner intent, external link fetching, `model-router.ts`, PR Brief, e2e flow.
- Decision: intent cost counts in the PR total (`totalPrCost`) through cumulative `pr_intent.cost_usd_total`.

## Data (migration 0016)
- `pr_intent` + head_sha, derived_at, confidence, sources (refs + counts, never content), prompt_tokens,
  provider, model, tokens_in/out, cost_usd (NULL = unknown, last derivation), cost_usd_total (sum of known costs
  of every derivation). `intent` column = summary.
- `findings.scope` (`in|out|NULL`); `reviews.out_of_scope_dropped int not null default 0`.

## Sources
| Source | Rule |
|---|---|
| title, description | from `pull_requests` |
| issues | `closes/fixes/resolves #N` (≤3); else first bare `#N` (weak). GitHub unavailable → `unresolved` |
| plan/spec | `docs/plans/*.md`, `<dir>/specs/*.md`, `e2e/docs/specs/*.md` or same-repo blob URL; read at `pr-<n>` via `GitClient.readFileAt` after `fetchPullHead`; ≤3 files × 8 000 chars; no clone / read failure → `unresolved` |
| commits | `pr_commits.message`, capped |
| outline | `diffOutline`: paths, +/-, hunk headers; never hunk bodies |
| external links | not fetched; host recorded as `unresolved` |

Confidence: `high` = meaningful description + strong issue/plan/spec; `medium` = description only;
`low` = otherwise; any unresolved plan/spec/external caps at `medium`; the model can only lower it.

## Flow
- Manual: `POST /pulls/:id/intent {force?}` → load PR, commits, diff → sources → `review_intent` model
  (default openrouter / deepseek/deepseek-v4-flash) → `completeStructured(schemaName 'Intent',
  requireParameters: true)` → clamp → upsert → `PrIntent`.
- Review: after the diff loads, `getOrDerive` (re-derive when missing or head SHA changed). Failure → Live Log
  warning, review continues without intent.
- Concurrency: one in-flight promise per `pr_id:head_sha`; manual POSTs and reviews join it; 409
  `intent_in_progress` only for a second manual `force` POST while a `force` derivation runs.

## Scope filter (decision, security-critical)
Applied in reviewer-core after grounding, only when intent exists and confidence ≠ `low`:
keep `in`/`null`; keep `out` CRITICAL and `out` category security/bug; drop `out` WARNING/SUGGESTION; if every
`out` finding would be dropped, keep the most serious one. Score is recomputed from survivors. Drops are
persisted in `RunTrace.dropped` (reason `out_of_scope`) and counted in `reviews.out_of_scope_dropped`.
`INJECTION_GUARD` is unchanged. Low-confidence intent never drops findings (labels are kept for the UI).

## API
| Method | Path | Behaviour |
|---|---|---|
| GET | `/pulls/:id/intent` | `PrIntent \| null`; `stale` = stored head ≠ PR head; 404 other workspace |
| POST | `/pulls/:id/intent` | `{force?}`; 200 `PrIntent`; 409 `intent_in_progress`; 422 `llm_key_missing`; 502 classifier failure (OpenRouter 404 → hint to pick another model); 10/min |

## Logging
Live Log + pino: provider, model, sources `{kind, ref, tokens, status}`, prompt_tokens, total, confidence,
cache, tokens/cost (manual). Never: description/issue/plan text, diff bodies, keys, full external URLs.
Bodies of findings dropped as out of scope live only in `RunTrace.dropped` (the audit trail for misses).

## Acceptance criteria
- `test/intent.it.test.ts`: derive, cache hit, stale, force, 404, 409, 422, 502, `requireParameters`, no bodies in
  logs/sources.
- `test/reviews.it.test.ts`: scope persisted, out-of-scope WARNING dropped and counted, CRITICAL kept, review
  without intent on classifier failure, re-derive on new head SHA, trace `dropped`/`intent`.
- `test/intent-refs.test.ts`, `test/git-adapter-safety.test.ts`: ref parsing, path allowlist, traversal.

## Open questions
- none (2026-12-03: intent cost counted in the PR total; no e2e flow).
```

### 10.2 `reviewer-core/specs/m3-intent-prompt.md`

```md
# M3 — Intent prompt & scope filter (reviewer-core)

## Goal
Pure building blocks for the intent classifier and an intent-aware review: no I/O, the only side effect stays
the injected LLMProvider.

## Behaviour
- `src/intent/`: `IntentResult` (summary, in_scope[], out_of_scope[], confidence, confidence_note; no length
  constraints in the JSON schema), `clampIntent` (summary ≤300, ≤7 items × ≤200 chars), `buildIntentPrompt`
  (trusted system constant + existing `INJECTION_GUARD`; every source in `<untrusted>`), `diffOutline` (paths,
  +/-, hunk headers only), `computeConfidence` / `finalConfidence` (model can only lower).
- `assemblePrompt`: optional `intent` → `## PR intent (derived, untrusted)` right after `## PR description`,
  with a trusted line asking for `scope` per finding (scope never changes severity). Absent → prompt unchanged.
  `PromptAssembly.intent` and slot `intent` for token accounting.
- `Finding.scope`: `z.enum(['in','out']).nullable().catch(null)` — required in the JSON schema, tolerant in Zod.
- `reviewPullRequest`: optional `intent` (every chunk); after grounding: no intent → all scope null; confidence
  `low` → no filter; else `applyScopeFilter`. Score from final survivors; `dropped` includes `out_of_scope`;
  `outOfScopeDropped` count.
- `OpenRouterProvider`: `StructuredRequest.requireParameters` → `provider.require_parameters = true`.

## Decisions (discussed per AGENTS.md "do not touch without discussion")
- `INJECTION_GUARD` text unchanged (pinned by test).
- Grounding unchanged; scope filtering is a separate post-step; score recompute rule extended to "after
  grounding and scope filter".
- Low-confidence intent never drops findings.

## Acceptance criteria
- Tests: intent prompt wrapping, outline without bodies, confidence table, clamp, schema print/assert for
  `scope`, prompt identity without intent, guard pinned, filter table (CRITICAL / security / bug kept, single
  signal kept, low skip, no-intent null), map-reduce keeps scope, `require_parameters` body.

## Open questions
- Intent in the CI runner (later milestone).
```

### 10.3 `client/specs/m3-intent-card.md`

```md
# M3 — Intent card & scope UI (client)

## Goal
Show what the PR is for, where the intent came from, and what the scope filter hid.

## Behaviour
- Overview tab: `IntentCard` first. Summary quote; IN SCOPE ✓ / OUT OF SCOPE ✕ lists; confidence badge;
  source chips (description, issue #N, plan/spec path; `unresolved` marked); `stale` badge when the PR head
  moved; Re-derive (`POST {force:true}`).
- States: skeleton; empty with Derive (`POST {}`); error; `llm_key_missing` → "Add a <provider> key in Settings"
  link to `/settings/api-keys` (review still runs without intent).
- Findings: "Out of scope" badge on kept findings with `scope === 'out'`; per run "N out-of-scope finding(s)
  hidden" with a link opening the run trace (`?trace=<runId>`).
- Trace drawer: `intent` prompt block with tokens; Intent section (provider/model, confidence, sources +
  status, cache) and the list of findings dropped as `out_of_scope`.
- Settings → Models: `review_intent` default openrouter / deepseek/deepseek-v4-flash (local mirror).
- Hooks: `usePrIntent`, `useDeriveIntent` (`setQueryData`); key `prIntent`; run start and run settle
  invalidate it. Strings in `messages/en/prReview.json` (`intent.*`).

## Acceptance criteria
- `IntentCard.test.tsx`: skeleton, empty → Derive, stale + Re-derive (force), missing-key hint.
- `FindingCard.test.tsx`: badge only for `scope: 'out'`. `RunTraceDrawer.test.tsx`: Intent section + dropped list.
- `keys.test.ts`: `["pr-intent", id]`.

## Open questions
- none (2026-12-03: no e2e flow for the card).
```

## Implementation log
<!-- filled by implementer -->
- T0 ✅ 2026-12-03 — files: server/specs/m3-intent.md, reviewer-core/specs/m3-intent-prompt.md, client/specs/m3-intent-card.md; verify: ls → pass
- T1 ✅ 2026-12-03 — files: shared contracts findings/review-api/trace/platform + adapters.ts (client copy synced); verify: check-shared.sh --fix && check-shared.sh → pass
- T2 ✅ 2026-12-03 — files: reviewer-core/src/llm/openrouter.ts, test/openrouter-structured.test.ts; also (needed because `scope` uses `.catch()`, Zod input type becomes unknown) adapters.ts `StructuredRequest.schema: ZodType<T, ZodTypeDef, unknown>` + reviewer-core/src/llm/structured.ts signatures; verify: npm test -- openrouter-structured && typecheck → pass
- T3 ✅ 2026-12-03 — files: reviewer-core/src/intent/{schema,prompt,outline,confidence,index}.ts, src/prompt.ts (export INJECTION_GUARD, text unchanged), src/index.ts, test/intent.test.ts, test/structured-scope.test.ts; schema print confirmed `scope: anyOf[{type:string,enum:[in,out]},{type:null}]`, required; verify: npm test -- intent structured-scope && typecheck → pass
- T4 ✅ 2026-12-03 — files: reviewer-core/src/prompt.ts, test/prompt.test.ts; verify: npm test -- prompt && typecheck → pass
- T5 ✅ 2026-12-03 — files: reviewer-core/src/review/scope.ts, src/review/run.ts, src/index.ts, test/scope.test.ts, test/run.test.ts; verify: npm test (61) && typecheck → pass
- T6 ✅ 2026-12-03 — files: server/src/db/schema/reviews.ts, migrations/0016_orange_millenium_guard.sql (+DELETE prefix) + meta; verify: db:generate; typecheck red only in T7/T9 files as expected
- T7 ✅ 2026-12-03 — files: modules/_shared/diff-loader.ts (moved, narrow deps), reviews/{run-executor(import only),repository,repository/review.repo,repository/pull.repo,helpers}.ts, tests reviews-helpers/contracts/grounding; verify: vitest run reviews-helpers contracts grounding adapters && arch:check → pass (typecheck still red in run-executor insertReview → T11, readFileAt → T9)
- T8 ✅ 2026-12-03 — files: modules/intent/{constants.ts,domain/refs.ts}, adapters/github/octokit.ts, test/intent-refs.test.ts; verify: vitest run intent-refs && arch:check → pass
- T9 ✅ 2026-12-03 — files: adapters/git/simple-git.ts (readFileAt, +refspec), adapters/mocks.ts (filesAt, fetchedPulls), test/git-adapter-safety.test.ts; verify: vitest run git-adapter-safety → pass; typecheck only run-executor error left (T11)
- T10 ⚠️ 2026-12-03 — files: modules/intent/{repository,service,helpers,compose,index,routes}.ts, modules/index.ts, test/intent-service.test.ts (10 unit tests, in-memory repo: derive/cache/stale/404/502/422/409/join/no-bodies), test/intent.it.test.ts (written; SKIPPED here — Docker/Testcontainers unavailable to the agent); verify: vitest run intent → unit pass, .it skipped; arch:check pass
- T10a ✅ 2026-12-03 — files: modules/pulls/{repository,service,status}.ts, test/pulls-status.test.ts (4 cases), test/pulls-routes.it.test.ts (intent row in rollup; .it skipped locally); verify: vitest run pulls && arch:check → pass (unit)
- T11 ⚠️ 2026-12-03 — files: reviews/{run-executor,service,compose,routes}.ts, app.ts, test/reviews.it.test.ts (3 new intent tests; .it skipped locally — no Docker); verify: pnpm typecheck && pnpm test (262 passed, 58 skipped = all .it) && arch:check → pass
- T12 ✅ 2026-12-03 — files: lib/feature-models.ts, lib/hooks/{keys,intent,reviews,index}.ts, keys.test.ts; verify: vitest run keys → pass (typecheck red only in FindingCard/FindingsPanel test fixtures → T14)
- T13 ✅ 2026-12-03 — files: client OverviewTab/{OverviewTab.tsx,_components/IntentCard/*}, page.tsx (prId), messages/en/prReview.json (intent.*); verify: vitest run IntentCard (4) && typecheck && lint && arch:check → pass
- T14 ✅ 2026-12-03 — files: FindingCard (+test), ReviewRunAccordion (hidden line + onOpenTrace), FindingsTab, RunTraceDrawer/{constants,TraceBody,_components/IntentSection/*,test}, FindingsPanel.test fixture, messages prReview.json/runs.json (trace strings live in `runs` namespace, where the drawer reads them; IntentSection uses icon FileText to avoid editing TraceSection); verify: client pnpm test (131) && typecheck && lint && arch:check → pass
- T15 ⚠️ 2026-12-03 — automated checks green: reviewer-core typecheck + test (61); server typecheck (src+test) + test (262 passed, 58 skipped = all *.it.test.ts, Docker not available to the agent) + arch:check; client typecheck + lint + test (131) + arch:check; check-shared.sh in sync. Live OpenRouter step, manual browser flow and the skipped *.it tests are pending for the user.
- 2026-12-03 · plan-verifier (base 80e9f1d..ce19bbc): 113 items — 98 met, 12 partially met, 0 not met, 3 cannot verify (all `*.it` suites skipped, no Docker); 9 outside-plan entries (implementer-reported deviations + `intent-service.test.ts`, `reviews/routes.ts`, `runs.json`). Gaps: no other-workspace test for intent cost rollup; 409/422/no-bodies only in unit tests; T16 pending.
- 2026-12-03 · architecture-reviewer: arch:check green (server + client), baseline unchanged, shared in sync; 0 critical / 0 major; minor: A1 adapters import `intent/domain/refs.ts` (readFileAt inherits intent path policy), A2 `PullRow`/`RepoRow` in `getOrDerive` signature, A3 `FindingScope` enum re-declared in `reviews/helpers.ts:20`, A4 pre-existing `_shared/diff-loader` → `adapters/git/diff-parser`.
- 2026-12-03 · Docker integration run: server 325/325 (all `*.it` green, repeated runs). Fixes: run-executor persists the trace before `completeAgentRun('done')` (pre-existing race, flaky skills.it), skills.it mocks openrouter, reviews.it fixture body ≥40 chars + body-leak assertion retargeted (30185be, 235c6f0).
- 2026-12-03 · plan-verifier re-run (..30185be): 117 items — 103 met, 9 partial, 4 not met (T16), 1 cannot verify (T15 manual). Gaps closed in 5cd3a52: intent.it 409 / 422 llm_key_missing / other-workspace 404 / no bodies; pulls-routes.it other-workspace intent cost; reviewer-core + client spec Scope/Non-goals and security-critical decisions.
- 2026-12-03 · user decisions after review: IntentCard auto-derives once when no intent is stored, refresh only via Re-derive (695d035); raw PR description block removed from Overview (a927a00). Specs updated.
- T16 ✅ 2026-12-03 — doc-writer: server/README.md (API map + Review context + sequence diagram), reviewer-core/README.md (Intent (M3)) (6b31488); main session (guard blocks doc-writer in docs/agent-prompts/, user approved): docs/agent-prompts/README.md (intent section in prompt order + classifier prompt), client/README.md (Overview intent card) (944364e).
