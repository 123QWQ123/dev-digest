# Development Plan: Project Context (attach repo docs to agents and skills, inject as `## Project context`)

- Status: DONE        <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 2
- Date: 2026-12-09
- Modules: server | client | reviewer-core
- Spec: `specs/2026-12-09-project-context.md` (SPEC-01, rev 2 applies planner proposals P1–P6; must be `approved` again before `/run-plan`)
- Designs: `docs/designs/2026-12-09-project-context-folder/` (`agent-context-tab.png`, `skill-context-tab.png`)
- Execution mode: multi-agent   <!-- chosen by the user 2026-12-09 -->

<!-- Rev 2 (2026-12-09): the user answered Q1–Q5 (all option A), chose multi-agent, accepted R1–R3 and
     rejected R4 (one PR). Spec rev 2 (P1–P6) is referenced; no task scope changed, only decisions recorded
     (T4, T5, T9, T11, T12, sections 0, 4, 8). -->

## 0. Execution mode
- **Chosen: multi-agent** (user, 2026-12-09). Why it was recommended: 14 tasks in 3 packages, plus a DB migration, a shared-contract change (server + client copy), a reviewer-core type change, and a new server module and client route. After T1 the server and client lines are independent, and each implementer loads only its package's skills.
- Grouping:
  - G0 = T1 [shared contracts, both copies]: first, alone.
  - G1 = T2–T7 [reviewer-core + server]: after G0.
  - ‖ G2 = T8–T13 [client]: after G0, in parallel with G1. It codes against the T1 contracts and mocks the API in tests.
  - Then architecture-reviewer ‖ /code-review → fix rounds by implementer (max 2) → plan-verifier → /pr-self-review.
  - T14 (the AC-20 demonstration) is manual and runs after everything else is green.
- Delivery: **one PR** (R4, two PRs, not chosen).
- Not chosen: the single-agent pass (T1 → … → T13 in one implementer run).

## 1. Goal & done criteria
Reviewer agents should be able to read the repo's own written intent (specs, docs, insights). Users pick markdown documents under any `specs/`, `docs/` or `insights/` folder of an imported repo (the configured search roots). They attach them, in order, to an agent or a skill for that repo and see the token cost. At run time the full text is injected as an untrusted `## Project context` block within a workspace token budget (default 8 000). The run trace shows which documents were included or dropped and their exact text. Done = every AC (AC-1 … AC-21) in section 1a is met and verified (AC-20 by demonstration).

## 1a. Traceability (AC → task → test → commit)
| AC-ID | Tasks | Test(s) that verify it | Commit |
|---|---|---|---|
| AC-1 | T4, T5, T6 | `server/test/context-domain.test.ts` "AC-1: matches only md under the configured roots at any depth"; `server/test/docs-source.test.ts` "AC-1: excludes .git, node_modules, vendor"; `server/test/context.it.test.ts` "AC-1: GET /repos/:id/context lists path, size, tokens, type sorted by path" | |
| AC-2 | T5, T6 | `server/test/context-domain.test.ts` "AC-2: type is nearest specs/docs/insights ancestor" | |
| AC-3 | T6, T8, T11 | `server/test/context.it.test.ts` "AC-3: list carries attached_to names for this repo"; `ContextCatalog.test.tsx` "AC-3: lists path, type badge, tokens, attached agents and skills" | |
| AC-4 | T6, T8, T9, T11 | `server/test/context.it.test.ts` "AC-4: GET /repos/:id/context/file returns full text"; `DocPreviewModal.test.tsx` "AC-4: shows path, tokens and rendered markdown" | |
| AC-5 | T6, T9, T11 | `server/test/context.it.test.ts` "AC-5: repo without clone → 422 repo_not_cloned"; `ContextAttachTab.test.tsx` and `ContextCatalog.test.tsx` "AC-5: error state with Retry, not an empty list" | |
| AC-6 | T3, T6, T8, T9, T10 | `server/test/context.it.test.ts` "AC-6: PUT agent attachments then GET returns the same ordered set"; `ContextAttachTab.test.tsx` "AC-6: ticking saves the set for (agent, repo)" | |
| AC-7 | T3, T6, T10 | `server/test/context.it.test.ts` "AC-7: PUT skill attachments does not bump skill version" | |
| AC-8 | T6, T9 | `server/test/context.it.test.ts` "AC-8: saved order is the PUT order"; `ContextAttachTab.test.tsx` "AC-8: ↑/↓ buttons reorder and save" | |
| AC-9 | T9 | `ContextAttachTab.test.tsx` "AC-9: header N of M attached, footer ≈ T tokens" | |
| AC-10 | T5, T6, T9 | `server/test/context.it.test.ts` "AC-10: attachment view returns budget and effective statuses"; `ContextAttachTab.test.tsx` "AC-10: warning names budget and dropped docs" | |
| AC-11 | T6, T9 | `server/test/context.it.test.ts` "AC-11: attached path gone from clone → missing, 0 tokens; PUT keeps it"; `ContextAttachTab.test.tsx` "AC-11: missing marker + Remove, excluded from total" | |
| AC-12 | T5, T7 | `server/test/context-domain.test.ts` "AC-12: agent docs first, then effective skills in skill order, dedup at first position"; `server/test/context-run.it.test.ts` "AC-12: prompt Project context block holds docs in that order" | |
| AC-13 | T5, T7 | `server/test/context-domain.test.ts` "AC-13: budget 8000, [5000,4000,2000] → included, over_budget, included"; `server/test/context-run.it.test.ts` "AC-13: over-budget doc absent from prompt, listed in trace" | |
| AC-14 | T7 | `server/test/context-run.it.test.ts` "AC-14: missing attached doc → run done, status missing" | |
| AC-15 | T2, T7 | `reviewer-core/test/prompt.test.ts` "AC-15: each doc wrapped untrusted with its path as label (escaped)"; `server/test/context-run.it.test.ts` "AC-15: trace user prompt contains <untrusted source=\"specs/a.md\">" | |
| AC-16 | T1, T5, T6, T12 | `server/test/context.it.test.ts` "AC-16: PUT /settings accepts 0 and 100000, rejects -1, 100001, 1.5"; `context-domain.test.ts` "AC-16: budget 0 drops every doc"; `SettingsProjectContext.test.tsx` "AC-16: field saves whole number, blocks out-of-range" | |
| AC-17 | T1, T7, T13 | `server/test/context-run.it.test.ts` "AC-17: trace prompt_assembly.project_context lists path, source, tokens, status"; `ProjectContextSection.test.tsx` "AC-17: section titled Project context — attached specs" | |
| AC-18 | T7, T13 | `server/test/context-run.it.test.ts` "AC-18: trace text unchanged after the repo file changes"; `RunTraceDrawer/helpers.test.ts` "AC-18: splits specs block per document"; `ProjectContextSection.test.tsx` "AC-18: expanding shows the injected text" | |
| AC-19 | T2, T7, T13 | `reviewer-core/test/prompt.test.ts` "AC-19: no specs → no Project context block"; `server/test/context-run.it.test.ts` "AC-19: no attachments for this repo → no block, no project_context"; `ProjectContextSection.test.tsx` "AC-19: section hidden when absent" | |
| AC-21 | T8, T9 | `ContextAttachTab.test.tsx` "AC-21: failed PUT restores previous ticks and order and shows context.attach.saveError" | |
| AC-22 | F5 (fix round 1) | `ContextCatalog.test.tsx` "AC-22: footer shows N files · ≈ T tokens total, independent of the filter" | |
| AC-20 | T14 | demonstration (manual): finding names the attached document + trace shows it `included` | |

If spec rev 2 renumbers nothing (the AC-IDs are stable) but rewords AC-1, AC-11 or AC-13, the test names above still apply. The implementer takes the expected values from the rev-2 text.

## 2. Scope
- In scope:
  - New server `context` module: list, file read, and attachment read/replace for agent/skill per repo.
  - New table and migration; workspace budget setting.
  - Run-time injection with budget, plus trace metadata.
  - reviewer-core per-document path label (escaped).
  - Client: Project Context page, agent and skill Context tabs, Settings "Review" section with the budget field, trace section, sidebar nav item.
- Out of scope (spec non-goals and things not asked for):
  - editing documents; automatic selection; embeddings (`code_chunks.source='spec'`, `IndexStatus`, `useReindexContext` stay untouched);
  - non-markdown files; reading the PR head; the CI runner path;
  - an arbitrary glob config / new glob dependency (D1);
  - mcp-server: it reads none of the changed routes (`mcp-server/src/infra/http-api.ts:34-44`);
  - developer docs (server README API map, env table): done afterwards by `doc-writer`.

## 3. Context read
| Source | Key constraint / fact |
|---|---|
| `specs/2026-12-09-project-context.md` | AC-1…AC-20, edge cases, NFR (p95 ≤ 1 s list, ≤ 300 ms run start, 0 LLM calls), security (paths only from listing, traversal 400); rev 2 = P1–P6 |
| `docs/designs/2026-12-09-project-context-folder/*.png`, `README.md` | Context tab layout: checkbox, path + folder, type badge, Preview, drag handle, filter, "N of M attached", "≈ T tokens", skill tab "Serializes as" |
| `CLAUDE.md` | shared is copied (server canonical → `check-shared.sh --fix`); reviewer-core consumed as TS source; no auth, 127.0.0.1 |
| `server/AGENTS.md:21-35` | new module → `modules/index.ts`; zod on routes; `*.it.test.ts` for DB tests; migrations generated, never edit existing |
| `server/INSIGHTS.md:26-27` | route → compose → service → repository; service gets repo as 2nd ctor arg; no `{...container}` spread (lazy getters) |
| `server/INSIGHTS.md:29` | effective skills only via `AgentsRepository.effectiveSkills` (link AND skill enabled) |
| `server/INSIGHTS.md:30` | grep `vendor/shared/contracts/` before inventing contracts; same-named schema → TS2308 |
| `server/INSIGHTS.md:32` | cross-module access via `<m>/index.ts` → compose factory (settings pattern) |
| `server/INSIGHTS.md:20` | services use `import type` from other modules' index; values injected from compose |
| `server/INSIGHTS.md:44` | `MockGitClient.readFile` returns `''` vs real throws → treat both as missing |
| `server/INSIGHTS.md:50` | empty-body POST → use `z.preprocess` if body optional |
| `server/INSIGHTS.md:51` | `completeAgentRun('done')` only after `saveRunTrace` — keep order |
| `server/INSIGHTS.md:17` | review `*.it` tests must mock `llm.openrouter` with Intent structured output (`test/skills.it.test.ts:51`) |
| `server/INSIGHTS.md:13` | never run prettier on server files |
| `client/INSIGHTS.md:16-17` | query keys only in `lib/hooks/keys.ts`; UI imports `ApiError` from `@/lib/api-error` |
| `client/INSIGHTS.md:18` | component used by two routes must live in `src/components/` (cross-route `_components` forbidden) |
| `client/INSIGHTS.md:20` | PUT replaces the whole set → hidden items must ride along (applies to missing attachments) |
| `client/INSIGHTS.md:34` | `Markdown` needs a scoped prose class (`.skill-prose`) for headings/lists |
| `client/INSIGHTS.md:45` | client may only `import type` from `@devdigest/shared` — mirror values (budget default, limits) locally |
| `client/INSIGHTS.md:29,33` | vitest can't filter `[repoId]` paths — filter by file name; use `userEvent.setup()` |
| `client/AGENTS.md:24-25` | `src/vendor/ui` internals: extend, don't fork |
| `reviewer-core/AGENTS.md:16,23-24,27-29` | no I/O; absent slots leave the prompt unchanged; INJECTION_GUARD semantics not to be changed |
| `reviewer-core/src/prompt.ts:47-51` | `wrapUntrusted(label, content)` puts label unescaped into `source="…"`; content escapes `</untrusted>` |
| `reviewer-core/src/prompt.ts:64,125-128,149,168` | `specs?: string[]`, label `spec-<i>`, block `## Project context` after repo skeleton; `assembly.specs` = joined block |
| `reviewer-core/src/review/run.ts:62,144,153` | `ReviewInput.specs?: string[]` passed through to `assemblePrompt` |
| `server/src/vendor/shared/contracts/trace.ts:41-60,63-76,133` | `PromptAssembly` (has `specs`, `skills_used` optional), slot `specs`, `specs_read` |
| `server/src/vendor/shared/contracts/platform.ts` (`SettingsKnown` / `Settings.passthrough()` / `SettingsUpdate = Settings.partial()`) | budget validated by the existing `PUT /settings` body schema |
| `server/src/vendor/shared/contracts/platform.ts:257-262` | pre-declared `SpecFile {path, content?, size?, updated_at?}` |
| `server/src/modules/settings/helpers.ts:10-14` | `rowsToSettings` applies NO defaults → budget default must be applied by the reader |
| `server/src/modules/settings/index.ts:2`, `compose.ts:19-22` | pattern for exposing a settings reader to other modules |
| `server/src/modules/reviews/run-executor.ts:4,47-53,197-204,210-246,283-337,531-535` | deps, ctor, effective skills, `reviewPullRequest` call, trace build, `specs_read: []` (both paths) |
| `server/src/modules/reviews/service.ts:40-48`, `compose.ts:6-11` | executor built inside `ReviewService` ctor; compose wires intent → same path for the context resolver |
| `server/src/modules/reviews/helpers.ts:109-119` | `promptTokens` fills slot `specs` automatically |
| `server/src/modules/agents/repository.ts:213-232` | `linkedSkills` / `effectiveSkills` |
| `server/src/modules/agents/routes.ts:151-167` | agent routes pattern (`getContext`, `IdParams`, `NotFoundError`) |
| `server/src/modules/conventions/service.ts:63-73` | `requireRepo` + `AppError('repo_not_cloned', …, 422)` pattern |
| `server/src/platform/contained-read.ts:18-37` | realpath containment, regular file, ≤ 2 MB (`MAX_CHECKOUT_FILE_BYTES`), returns `null` on refusal |
| `server/src/adapters/codeindex/ripgrep.ts:142-160`, `modules/repo-intel/pipeline/walk.ts` | existing walk patterns (Dirent `isFile` does not follow symlinks) |
| `server/src/adapters/tokenizer/index.ts` | `Tokenizer.count` (tiktoken, falls back to chars/4), same one `POST /tokens/count` uses (`modules/tokens/service.ts:11-17`) |
| `server/src/platform/container.ts:41-55,131-135` | `ContainerOverrides`, lazy getters |
| `server/src/platform/config.ts:15-46` | zod env schema → `AppConfig` (place for `PROJECT_CONTEXT_ROOTS`) |
| `server/package.json` | no glob library among the dependencies → D1 roots list |
| `server/src/db/schema/agents.ts`, `skills.ts`, `repos.ts`, `core.ts:34-49` | owners (uuid PKs), `settings` KV table; no attachment table exists → new table |
| `server/src/db/migrations/` | last is `0017_sudden_kabuki.sql` → new one is 0018 (generated) |
| `server/.dependency-cruiser.cjs:61-90` | adapters may import only modules' `ports|types|domain`; no cross-module internals except `index|types|ports` |
| `client/src/lib/hooks/core.ts:123-138`, `keys.ts:14` | `useContextFiles` / `queryKeys.context` pre-declared; `useReindexContext` targets a route that does not exist |
| `client/src/vendor/ui/nav.ts:21-35,46-49` | NAV has no `context` item (only `activeKeyFor` maps it, `components/app-shell/helpers.ts:30`); `SETTINGS_SECTIONS` = api-keys, models |
| `client/src/vendor/ui/kit/Modal.tsx:4-50` | `role="dialog"`, no Esc handler, no focus trap → D5 wrapper |
| `client/src/app/agents/[id]/_components/AgentEditor/{AgentEditor.tsx,constants.ts}` | tab registry + render switch |
| `client/src/app/agents/[id]/_components/AgentEditor/_components/SkillsTab/{SkillsTab.tsx,helpers.ts}` | drag + ↑/↓ reorder, filter, optimistic commit — pattern to copy |
| `client/src/app/skills/_components/SkillsView/{constants.ts:4-10,_components/SkillDetail/SkillDetail.tsx:84-109}` | skill detail tabs |
| `client/src/app/repos/[repoId]/conventions/page.tsx` | repo page pattern (`AppShell`, `RepoNotFound`, `useActiveRepo`) |
| `client/src/lib/repo-context.tsx:46-60` | `useActiveRepo()` gives the shell-selected repo (null when none) |
| `client/src/app/settings/[section]/_components/SettingsView/{SettingsView.tsx,constants.ts}` | section switch |
| `client/src/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer/_components/TraceBody/TraceBody.tsx:42-54,79-117` | `specs_read` row; Prompt assembly; specs PromptBlock at :107 |
| `client/messages/en/context.json` | rejected copy (`.devdigest/specs/`, edit/save keys) to rewrite |
| `.claude/skills/pr-self-review/routing.json` | skill routing used for the Skills lines below |
| `.claude/skills/onion-architecture/SKILL.md` (preloaded) | rings; port for fs I/O + mock; compose builds repo; domain pure; repo returns mapped types |
| `.claude/skills/frontend-architecture/SKILL.md` (preloaded) | colocate → promote; 2 routes → `src/components/`; hooks per domain; strings in messages |
| `.claude/skills/fastify-best-practices/SKILL.md` | schema-first routes; rules files `routes.md`, `schemas.md`, `testing.md` named per task |
| `.claude/skills/zod/SKILL.md` | `schema-use-enums`, `object-optional-vs-nullable`, `type-export-schemas-and-types`, `schema-coercion-for-form-data` (query params) |
| `.claude/skills/drizzle-orm-patterns/SKILL.md` | schema/queries/transactions; migrations via drizzle-kit |
| `.claude/skills/postgresql-table-design/SKILL.md:13,19-20,68-70` | index FK columns manually; FK `ON DELETE`; CHECK; `NULLS NOT DISTINCT` |
| `.claude/skills/security/SKILL.md` | A01 ownership/workspace scoping, A05 injection (path traversal, prompt), A10 fail-safe |
| `.claude/skills/react-best-practices/SKILL.md:37-75,142-148` | derive don't store; no effect for events; aria-live polite; modal focus trap + Esc |
| `.claude/skills/next-best-practices/SKILL.md` | `'use client'` pages, `useParams` |
| `.claude/skills/react-testing-library/SKILL.md` | role/label queries first, `userEvent`, `findBy` for async |
| `.claude/skills/typescript-expert/SKILL.md` | strict typing, no `any` |
| `.claude/skills/sdd-spec/review-checklist.md` section A | gate passed |
| `.claude/skills/ux-states-a11y/SKILL.md` | loading/empty/error/partial states, live region, Esc + focus return |

## 4. Affected modules & contracts
- Shared schemas (`server/src/vendor/shared/contracts/…`, then `./scripts/check-shared.sh --fix`):
  - `platform.ts` (Project Context section):
    ```ts
    export const ContextDocType = z.enum(['specs', 'docs', 'insights']);
    export const ContextOwnerKind = z.enum(['agent', 'skill']);
    export const ContextOwnerRef = z.object({ kind: ContextOwnerKind, id: z.string().uuid(), name: z.string() });
    export const SpecFile = z.object({            // extended (pre-declared)
      path: z.string(), content: z.string().nullish(), size: z.number().int().nullish(),
      updated_at: z.string().nullish(),
      tokens: z.number().int().nonnegative(), type: ContextDocType,
      attached_to: z.array(ContextOwnerRef).optional(),   // AC-3, list endpoint only
    });
    export const ContextAttachment = z.object({ path: z.string(), tokens: z.number().int().nonnegative(), missing: z.boolean(), type: ContextDocType.nullable() });
    export const ContextAttachmentSet = z.object({
      repo_id: z.string().uuid(), owner: ContextOwnerRef,
      items: z.array(ContextAttachment),            // saved order (AC-6/7/8/11)
      total_tokens: z.number().int(),               // own non-missing docs (AC-9)
      budget: z.number().int(),                     // workspace budget (AC-10)
      effective: z.array(ProjectContextEntry),      // agent: agent+effective skills; skill: own — budget applied (AC-10)
    });
    export const SetContextAttachmentsInput = z.object({ paths: z.array(z.string().min(1).max(1024)).max(1000) });
    // SettingsKnown += project_context_budget: z.number().int().min(0).max(100_000).default(8000)
    // + exported const PROJECT_CONTEXT_BUDGET_DEFAULT = 8000 (server-side use; client mirrors it)
    ```
  - `trace.ts`:
    ```ts
    export const ProjectContextStatus = z.enum(['included', 'over_budget', 'missing']);
    export const ProjectContextEntry = z.object({
      path: z.string(), source: z.object({ kind: ContextOwnerKind, name: z.string() }),
      tokens: z.number().int().nonnegative(), status: ProjectContextStatus,
    });
    // PromptAssembly += project_context: z.array(ProjectContextEntry).optional()  (absent on old traces)
    ```
    `ContextOwnerKind` lives in `trace.ts`. `platform.ts` imports from `trace.ts`, never the reverse, so there is no cycle.
- API routes (new `context` module, all workspace-scoped via `getContext`):
  - `GET /repos/:id/context` → `SpecFile[]` (no `content`), sorted by path. 422 `repo_not_cloned` / `clone_unreadable` (AC-5).
  - `GET /repos/:id/context/file?path=` → `SpecFile` with `content`. 400 if the path is not in the listing (traversal, absolute, symlink-out, outside the roots). 404 when the repo is unknown. 422 when the file is unreadable (> 2 MB, non-UTF-8).
  - `GET /repos/:id/context/attachments/:kind/:ownerId` → `ContextAttachmentSet`. 404 if the owner is not in the workspace.
  - `PUT /repos/:id/context/attachments/:kind/:ownerId` with body `SetContextAttachmentsInput` → `ContextAttachmentSet`. Replaces the set in array order. Each path must be in the current listing OR already attached to this owner, so attached paths missing from the clone are kept (spec rev 2, P6). Anything else → 400; duplicates → 400.
  - `PUT /settings` (existing) now validates `project_context_budget` (AC-16).
- DB tables: new `project_context_attachments` (migration 0018, generated by drizzle-kit):
  - Columns: `id uuid pk`; `workspace_id → workspaces` (cascade); `repo_id → repos` (cascade); `agent_id uuid null → agents` (cascade); `skill_id uuid null → skills` (cascade); `path text not null`; `position int not null`.
  - `CHECK (num_nonnulls(agent_id, skill_id) = 1)` — R3 accepted.
  - Unique `(repo_id, agent_id, skill_id, path) NULLS NOT DISTINCT`, plus indexes on `agent_id`, `skill_id` and `repo_id`.
  - Stores paths only. Deleting an agent, skill or repo cascades.
  - The budget lives in the existing `settings` KV (`key='project_context_budget'`), so it needs no migration.
- Server config (D1): `PROJECT_CONTEXT_ROOTS` env (comma-separated folder names, default `specs,docs,insights`) → `AppConfig.projectContextRoots: string[]`. A file is a context doc when some ancestor directory name is one of the roots and it ends in `.md`. With the default roots this is the same as `**/{specs,docs,insights}/**/*.md`. No glob dependency.
- reviewer-core: `PromptParts.specs` / `ReviewInput.specs` change from `string[]` to `ProjectContextDoc[]` (`{ label: string; content: string }`, exported from `index.ts`). The label is the repo path. `wrapUntrusted` neutralises `"`, `<`, `>`, CR and LF in the label (spec rev 2, P5).
- Client:
  - New route `app/repos/[repoId]/context/`.
  - Shared `components/project-context/` (DocTypeBadge, DocPreviewModal, ContextAttachTab).
  - Hooks in `lib/hooks/context.ts`.
  - New `context` tab in the agent editor and in the skill detail.
  - Settings section `review` (D2).
  - `ProjectContextSection` in the RunTraceDrawer.
  - NAV item in the WORKSPACE group (D3).
  - Messages in `context.json`, `runs.json`, `agents.json`, `skills.json`, `settings.json`.

## 5. Tasks

### T1 [shared] Contracts for project context, attachments, trace metadata and budget
- Files: `server/src/vendor/shared/contracts/platform.ts` (edit), `server/src/vendor/shared/contracts/trace.ts` (edit), `server/test/contracts.test.ts` (edit), `client/src/vendor/shared/**` (synced by `./scripts/check-shared.sh --fix`, never hand-edited)
- Change:
  - Add the schemas from section 4.
  - Extend `SpecFile`; add optional `project_context` to `PromptAssembly`; add `project_context_budget` to `SettingsKnown`.
  - First grep `contracts/` for name clashes (INSIGHTS:30).
- AC: enabler for AC-1, AC-2, AC-3, AC-6, AC-7, AC-9, AC-10, AC-11, AC-16, AC-17
- Skills: zod (→ `references/schema-use-enums.md`, `references/object-optional-vs-nullable.md`), typescript-expert
- Depends on: —
- Acceptance:
  - An old `RunTrace` fixture without `project_context` still parses.
  - `SettingsUpdate` rejects `project_context_budget` -1, 100001 and 1.5, and accepts 0 and 100000.
  - Both shared copies are identical.
- Tests by: implementer (AC-16 schema bounds, old-trace parse)
- Verify: `./scripts/agent-check.sh shared` and `./scripts/agent-check.sh server test related server/test/contracts.test.ts`

### T2 [reviewer-core] Per-document path label for `## Project context`
- Files: `reviewer-core/src/prompt.ts` (edit), `reviewer-core/src/review/run.ts` (edit: type of `specs`), `reviewer-core/src/index.ts` (edit: export `ProjectContextDoc`), `reviewer-core/test/prompt.test.ts` (edit)
- Change:
  - `specs?: ProjectContextDoc[]`. Each doc is rendered as `wrapUntrusted(doc.label, doc.content)`, in order, joined by blank lines.
  - `wrapUntrusted` makes the label attribute-safe (replaces `"`, `<`, `>`, `\r`, `\n`). Existing constant labels are unchanged.
  - No change to `INJECTION_GUARD`, the section order, or the absent-slot behaviour.
- AC: AC-15, AC-19 (and enabler for AC-12)
- Skills: typescript-expert, security
- Depends on: —
- Acceptance:
  - Each doc gets `<untrusted source="specs/a.md">`, in order.
  - Content containing `</untrusted>` stays escaped.
  - A label containing `">` or a newline cannot close the attribute.
  - With `specs` empty or undefined there is no `## Project context` heading, and `assembly.specs` is null.
- Tests by: implementer (AC-15, AC-19, label escaping)
- Verify: `./scripts/agent-check.sh reviewer-core` (server typecheck is re-run in T7)

### T3 [server] Attachments table + migration 0018
- Files: `server/src/db/schema/context.ts` (edit: `projectContextAttachments`), `server/src/db/schema.ts` (edit if tables are re-exported there), `server/src/db/migrations/0018_*.sql` + `meta/*` (new, via `pnpm db:generate`)
- Change:
  - Create the table from section 4: owner as two nullable FKs, CHECK exactly-one-owner, unique NULLS NOT DISTINCT, FK indexes.
  - If drizzle-kit can't emit `NULLS NOT DISTINCT`, use two partial unique indexes instead (`WHERE agent_id IS NOT NULL` / `WHERE skill_id IS NOT NULL`).
- AC: enabler for AC-6, AC-7, AC-8 (cascade deletes per spec "Module interaction")
- Skills: onion-architecture, drizzle-orm-patterns (→ `references/schema-definition.md`, `references/migrations.md`), postgresql-table-design, typescript-expert, security
- Depends on: —
- **DB migration**: yes. New table only; existing migrations untouched.
- Acceptance:
  - The migration applies on a fresh DB (`*.it` tests run migrations).
  - Deleting an agent, skill or repo removes its rows (asserted in T6's it-test).
- Tests by: implementer (covered by T6 `context.it.test.ts` "cascade on delete")
- Verify: `./scripts/agent-check.sh server typecheck`

### T4 [server] Config roots (D1) + docs source port, fs adapter, mock
- Files:
  - `server/src/platform/config.ts` (edit: `PROJECT_CONTEXT_ROOTS` → `projectContextRoots`, default `['specs','docs','insights']`; trims, drops empties, rejects names containing `/`)
  - `server/src/modules/context/ports.ts` (new: `ProjectDocsSource { listMarkdown(cloneRoot): Promise<{ path: string; size: number; mtimeMs: number }[]>; read(cloneRoot, rel): Promise<string | null> }`)
  - `server/src/adapters/docs/index.ts` (new: `FsProjectDocsSource`)
  - `server/src/platform/container.ts` (edit: lazy `docs` getter + `ContainerOverrides.docs`)
  - `server/src/adapters/mocks.ts` (edit: in-memory `MockProjectDocsSource`)
  - `server/test/docs-source.test.ts` (new, temp dir)
- Change:
  - Walk recursively. Return `.md` regular files only.
  - Skip directories named `.git`, `node_modules` and `vendor`.
  - Skip symlinks: Dirent `isFile()` is false for them, so they are never listed.
  - Paths are relative, with forward slashes.
  - `read` uses `readContainedFile` (containment, ≤ 2 MB). It decodes UTF-8 with `fatal: true`; invalid UTF-8, a NUL byte or a file over 2 MB → `null` (spec rev 2 edge case, P4).
  - The port lives in `modules/context/ports.ts`, because adapters may import a module's `ports.ts` (`.dependency-cruiser.cjs:61-67`).
- AC: AC-1 (exclusions, symlinks); enabler for AC-4, AC-11, AC-14 (edge cases: non-UTF-8, > 2 MB, symlink)
- Skills: onion-architecture (→ `references/layers-and-placement.md`), fastify-best-practices (→ `rules/configuration.md`) for `platform/config.ts` and `container.ts`, typescript-expert, security, zod (config.ts imports zod)
- Depends on: —
- Acceptance: in a temp clone with `server/specs/a.md`, `node_modules/x/docs/b.md`, `vendor/docs/c.md`, `.git/docs/d.md`, a symlink `docs/evil.md → ../../outside.md`, a binary `docs/bin.md` and a 3 MB `docs/big.md`:
  - `listMarkdown` lists only `server/specs/a.md`, `docs/bin.md` and `docs/big.md`.
  - `read` returns `null` for `docs/bin.md` and `docs/big.md`.
  - Config with `PROJECT_CONTEXT_ROOTS` unset → `['specs','docs','insights']`.
- Tests by: implementer (AC-1 exclusions, symlink, non-UTF-8, > 2 MB, config default)
- Verify: `./scripts/agent-check.sh server test related server/test/docs-source.test.ts` + `./scripts/agent-check.sh server arch`

### T5 [server] Context domain (pure rules)
- Files: `server/src/modules/context/domain.ts` (new), `server/src/modules/context/constants.ts` (new: excluded dirs), `server/test/context-domain.test.ts` (new)
- Change: pure functions, no I/O.
  - `isContextDoc(path, roots)`: true when some ancestor directory segment is in `roots` and the file ends in `.md`; false under the excluded dirs.
  - `docTypeFor(path, roots)`: the nearest ancestor in `roots` (AC-2).
  - `resolveEffective(agent: {name, paths}, skills: {name, paths}[])`:
    - agent docs first, then each skill's docs in skill order (AC-12);
    - a repeated path is kept only at its first position, with that position's source.
  - `applyBudget(docs: {path, tokens, missing, source}[], budget)` (**D4**, spec rev 2 AC-13):
    - walk the docs in order, keeping a running total;
    - a missing doc → `missing`;
    - a doc whose tokens would push the total over the budget → `over_budget`, skipped; later docs are still tried;
    - budget 0 → every non-missing doc is `over_budget` (AC-16).
  - `sumTokens(items)`: ignores missing docs (AC-9, AC-11).
- AC: AC-1, AC-2, AC-12, AC-13, AC-16 (and enabler for AC-10, AC-17)
- Skills: onion-architecture, typescript-expert, security
- Depends on: —
- Acceptance:
  - `docTypeFor`: `docs/specs/b.md` → `specs`; `docs/adr/c.md` → `docs`; `server/specs/a.md` → `specs`.
  - `isContextDoc`: root `README.md` → not a doc.
  - Order and dedup as in AC-12.
  - Budget 8000 with [5000, 4000, 2000] → included, over_budget, included.
  - Budget 0 → all over_budget.
- Tests by: implementer (AC-1, AC-2, AC-12, AC-13, AC-16)
- Verify: `./scripts/agent-check.sh server test related server/test/context-domain.test.ts`

### T6 [server] `context` module: list, file, attachments, budget reader
- Files:
  - `server/src/modules/context/{repository.ts,service.ts,routes.ts,compose.ts,index.ts,helpers.ts}` (new)
  - `server/src/modules/index.ts` (edit: register `context`)
  - `server/src/modules/settings/{compose.ts,index.ts}` (edit: export `createProjectContextBudgetReader(container)` → `(workspaceId) => Promise<number>`; applies default 8000, and invalid values fall back to the default)
  - `server/test/context.it.test.ts` (new)
- Change:
  - Repository. All queries are scoped by workspace.
    - `findRepo(ws, repoId)`
    - `ownerInWorkspace(ws, kind, id)` → `{id, name}`
    - `listAttachments(repoId, owner)`, ordered by position
    - `replaceAttachments(ws, repoId, owner, paths)`: one transaction (delete, then insert with positions)
    - `attachmentsForOwners(repoId, agentId, skillIds)`
    - `attachedToByPath(ws, repoId)` → agent and skill names (join)
  - Service:
    - `list`:
      - `requireRepo`; null `clonePath` → `AppError('repo_not_cloned', 422)`; unreadable root → `AppError('clone_unreadable', 422)`.
      - Walk with `isContextDoc` over `config.projectContextRoots`.
      - Read and count with `tokenizer.count`. **R1**: in-memory cache keyed by repoId + path + size + mtimeMs, module-level in compose. An unreadable file → tokens 0.
      - Then `docTypeFor`, `attached_to`, sort by path.
    - `file`:
      - The path must be in the listing, otherwise `ValidationError` (400).
      - Read the file; unreadable → 422.
    - `getAttachments` / `setAttachments`:
      - Owner check → 404; PUT validation as in section 4.
      - The response is built from the listing plus `applyBudget`.
      - Agent kind: `resolveEffective` with the names and order from `agentsRepo.effectiveSkills(agentId)`. Skill kind: the skill's own list.
    - `resolveForRun(ws, repoId, agentId, skills)`, used by T7 (**R2**):
      - No full walk. Read only the attached paths, re-check `isContextDoc`, count tokens, apply the budget.
      - Returns `{ included: {path, content}[], entries: ProjectContextEntry[], totalTokens }`.
      - Never throws: any error → empty result plus a reason for the log.
  - Routes:
    - zod params: `id` uuid, `kind` = `ContextOwnerKind`, `ownerId` uuid;
    - query `{ path: z.string().min(1).max(1024) }`;
    - body `SetContextAttachmentsInput`;
    - response schemas.
  - `index.ts` exports only `createProjectContextResolver(container)` and the `ProjectContextResolver` type.
- AC: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-10, AC-11, AC-16 (server side)
- Skills: onion-architecture (→ `references/fastify.md`, `references/drizzle.md`), fastify-best-practices (→ `rules/routes.md`, `rules/schemas.md`, `rules/error-handling.md`, `rules/testing.md`), drizzle-orm-patterns (→ `references/transactions.md`, `references/queries-joins-aggregations.md`), zod, typescript-expert, security
- Depends on: T1, T3, T4, T5
- Acceptance:
  - The AC tests in 1a for T6 pass.
  - `GET …/context/file?path=`: `../../etc/passwd` → 400; `/abs.md` → 400; `README.md` → 400.
  - PUT with a path outside the listing → 400; with a duplicate path → 400.
  - Another workspace's agent id → 404.
  - A re-PUT that keeps an attached-but-missing path → 200.
  - A skill PUT leaves the `GET /skills/:id` `version` unchanged.
  - Deleting the agent removes its rows.
  - `PUT /settings {project_context_budget: 0|100000}` → 200; `-1|100001|1.5` → 4xx.
- Tests by: implementer (AC-1…AC-11 server parts, AC-16 server, security cases). The it-test uses a temp clone dir with the real `FsProjectDocsSource` and sets `repos.clone_path`.
- Verify: `./scripts/agent-check.sh server test related server/src/modules/context/service.ts` then `./scripts/agent-check.sh server test context.it.test.ts`

### T7 [server] Inject project context into review runs + trace
- Files:
  - `server/src/modules/reviews/run-executor.ts` (edit)
  - `server/src/modules/reviews/service.ts` (edit: pass the resolver to the executor)
  - `server/src/modules/reviews/compose.ts` (edit: build the resolver via `context/index.ts`)
  - `server/test/context-run.it.test.ts` (new)
- Change:
  - After `effectiveSkills` (`run-executor.ts:199`), call `projectContext.resolveForRun(workspaceId, pull.repoId, agent.id, skills.map(l => ({ id: l.skill.id, name: l.skill.name })))`.
  - Pass `specs: included.map(d => ({ label: d.path, content: d.content }))`, only when it is non-empty.
  - Trace:
    - `specs_read` = the included paths;
    - `prompt_assembly.project_context` = the entries, only when there are any (AC-19).
  - Log one line with `runLog.info`: `Project context: N included, M dropped (x over budget, y missing), T tokens`.
  - The resolver is a narrow dependency in the 5th ctor arg. Services use `import type` only (INSIGHTS:20).
  - Keep `saveRunTrace` before `completeAgentRun('done')` (INSIGHTS:51).
- AC: AC-12, AC-13, AC-14, AC-15, AC-17, AC-18, AC-19, AC-16 (run side)
- Skills: onion-architecture, typescript-expert, security
- Depends on: T2, T6
- Acceptance:
  - Agent docs [a, b] plus skill docs [b, c] → the prompt (`trace.prompt_assembly.user`) has a, b, c in that order, each wrapped as `<untrusted source="<path>">`.
  - Budget 0 → no block, and every entry is `over_budget`.
  - A deleted file → the run ends `done` and its entry is `missing`.
  - Changing the file after the run leaves `prompt_assembly.specs` unchanged.
  - Attachments only for repo A, review of a repo B PR → no block and no `project_context`.
  - A globally disabled skill → its docs are absent.
  - `prompt_tokens.specs` is filled.
  - The it-test mocks `llm.openrouter` with the Intent output (INSIGHTS:17).
- Tests by: implementer (AC-12…AC-19 run side)
- Verify: `./scripts/agent-check.sh server` then `./scripts/agent-check.sh server test context-run.it.test.ts`

### T8 [client] Hooks + query keys + client constants
- Files:
  - `client/src/lib/hooks/context.ts` (new). Move `useContextFiles` here from `core.ts`, and add:
    - `useContextFile(repoId, path)`
    - `useContextAttachments(repoId, kind, ownerId)`
    - `useSetContextAttachments(repoId, kind, ownerId)`: optimistic with rollback; invalidates the `context(repoId)` list for `attached_to`.
  - `client/src/lib/hooks/core.ts` (edit: remove the moved hook; `useReindexContext` untouched)
  - `client/src/lib/hooks/index.ts` (edit: re-export line only, no new `export *`)
  - `client/src/lib/hooks/keys.ts` (edit: `contextFile`, `contextAttachments`, `contextAttachmentsAll(repoId)`)
  - `client/src/lib/hooks/keys.test.ts` (edit)
  - `client/src/lib/project-context.ts` (new: mirrored values `PROJECT_CONTEXT_BUDGET_DEFAULT = 8000`, `PROJECT_CONTEXT_BUDGET_MAX = 100000`; INSIGHTS:45)
- AC: enabler for AC-3, AC-4, AC-6, AC-7, AC-8, AC-16
- Skills: frontend-architecture, react-best-practices, security, react-testing-library (tests)
- Depends on: T1
- Acceptance: `keys.test.ts` pins the new keys. Types come from `@devdigest/shared` via `import type` only.
- Tests by: implementer (keys)
- Verify: `./scripts/agent-check.sh client test related client/src/lib/hooks/context.ts client/src/lib/hooks/keys.ts`

### T9 [client] Shared project-context components (badge, preview dialog, attach tab)
- Files: `client/src/components/project-context/` (new):
  - `DocTypeBadge/`
  - `DocPreviewModal/` (+ test)
  - `ContextAttachTab/` (`ContextAttachTab.tsx`, `helpers.ts`, `constants.ts`, `styles.ts`, `index.ts`, `ContextAttachTab.test.tsx`, `helpers.test.ts`)
  - `index.ts` (single named re-exports)
- Change:
  - `ContextAttachTab({ ownerKind, ownerId, variant })`:
    - Uses `useActiveRepo()`. With no repo selected it shows a prompt to select one.
    - States: Skeleton while loading; `ErrorState` with Retry on a list error, including 422 `repo_not_cloned` (AC-5); EmptyState `context.empty` when there are no docs.
    - Rows: attached first in saved order, then the rest by path. Each row has a checkbox named by its path, the path with the folder dimmed, a `DocTypeBadge` and a Preview button.
    - Reorder by drag or ↑/↓ buttons, as in SkillsTab. Reordering is disabled while a filter is active.
    - The filter is a case-insensitive path substring.
    - Header "N of M attached"; footer "≈ T tokens" (own non-missing docs). Both are announced in an `aria-live="polite"` region.
    - Budget warning: lists the `over_budget` entries from `effective`, naming the budget and the paths (AC-10).
    - Missing rows show a "missing" badge and a Remove action, and are excluded from the total. Missing paths are kept in every PUT unless the user removes them (INSIGHTS:20).
    - `variant="skill"` adds "Serializes as": the ordered path list under `## Project context`.
  - `DocPreviewModal` (**D5**) wraps the untouched `vendor/ui` `Modal`:
    - title = path, subtitle = tokens, body = `Markdown` in `.skill-prose`;
    - Esc closes it, focus is trapped inside, and on close focus returns to the Preview button;
    - an unreadable file (422) shows the error text.
  - Pure helpers: `buildRows`, `toggle`, `move`, `sumTokens`, `matchesFilter`, `droppedPaths`.
- AC: AC-4, AC-5, AC-6, AC-8, AC-9, AC-10, AC-11, AC-21 (UI)
- Skills: frontend-architecture, react-best-practices, security, react-testing-library
- Depends on: T8
- Acceptance:
  - The AC tests in 1a for T9 pass.
  - Esc closes the preview and focus returns to the Preview button.
  - The filter never changes the attachments.
  - A failed PUT (mock 500) restores the previous ticks and order and shows `context.attach.saveError` (AC-21).
- Tests by: implementer (AC-4, AC-5, AC-6, AC-8, AC-9, AC-10, AC-11, AC-21 + helpers)
- Verify: `./scripts/agent-check.sh client test related client/src/components/project-context/ContextAttachTab/ContextAttachTab.tsx client/src/components/project-context/DocPreviewModal/DocPreviewModal.tsx`

### T10 [client] Context tabs in the agent editor and skill editor
- Files:
  - `client/src/app/agents/[id]/_components/AgentEditor/{constants.ts,AgentEditor.tsx,AgentEditor.test.tsx}` (edit: tab `context` after `skills`)
  - `client/src/app/skills/_components/SkillsView/{constants.ts,_components/SkillDetail/SkillDetail.tsx}` (edit: tab `context` after `config`)
  - `client/messages/en/agents.json`, `client/messages/en/skills.json` (edit: tab labels)
- Change:
  - Agent editor renders `<ContextAttachTab ownerKind="agent" ownerId={agent.id} variant="agent" key={agent.id} />`.
  - Skill detail renders the same with `variant="skill"`.
- AC: AC-6, AC-7 (UI wiring)
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, react-testing-library
- Depends on: T9
- Acceptance: `?tab=context` opens the Context tab in both editors.
- Tests by: implementer (AgentEditor tab presence; skill tab smoke inside an existing or new SkillDetail test)
- Verify: `./scripts/agent-check.sh client test related client/src/app/agents/[id]/_components/AgentEditor/AgentEditor.tsx` (filter by file name: `AgentEditor`)

### T11 [client] Project Context page + sidebar item (D3) + messages rewrite
- Files:
  - `client/src/app/repos/[repoId]/context/page.tsx` (new, following `conventions/page.tsx`)
  - `client/src/app/repos/[repoId]/context/_components/ContextCatalog/{ContextCatalog.tsx,styles.ts,index.ts,ContextCatalog.test.tsx}` (new)
  - `client/src/vendor/ui/nav.ts` (edit: add `{ key: "context", label: "Project Context", icon: "Folder", href: "/repos/:repoId/context" }` to the WORKSPACE group after `pulls`; extension only)
  - `client/messages/en/context.json` (rewrite):
    - drop the `.devdigest/specs/` copy and the edit/save keys;
    - `empty.title` = "No documents in specs/, docs/ or insights/";
    - add keys for list, preview, attached, missing, budget warning, no-repo, serializes-as, N of M, ≈ T tokens.
- Change:
  - A read-only catalog with a filter.
  - Rows show path, `DocTypeBadge`, tokens, the attached agent and skill names, and Preview.
  - States: loading, empty, error with Retry, and `RepoNotFound`.
- AC: AC-3, AC-4, AC-5
- Skills: frontend-architecture (→ `references/nextjs-architecture.md`), react-best-practices, next-best-practices, security, react-testing-library
- Depends on: T8, T9
- Acceptance:
  - The AC tests in 1a for T11 pass.
  - The page has one `h1`.
  - The sidebar shows "Project Context" in WORKSPACE, highlighted on the route.
- Tests by: implementer (AC-3, AC-4, AC-5, empty state)
- Verify: `./scripts/agent-check.sh client test related "client/src/app/repos/[repoId]/context/_components/ContextCatalog/ContextCatalog.tsx"` (filter: `ContextCatalog`)

### T12 [client] Settings section "Review" (D2) with the project-context budget field
- Files:
  - `client/src/vendor/ui/nav.ts` (edit: `SETTINGS_SECTIONS` += `{ key: "review", label: "Review" }`)
  - `client/src/app/settings/[section]/_components/SettingsView/{SettingsView.tsx,constants.ts}` (edit: `SECTION_REVIEW`)
  - `client/src/app/settings/[section]/_components/SettingsView/_components/SettingsProjectContext/{SettingsProjectContext.tsx,styles.ts,index.ts,SettingsProjectContext.test.tsx}` (new)
  - `client/messages/en/settings.json` (edit)
- Change:
  - A numeric input labelled "Project context budget (tokens)"; it shows 8000 when the setting is unset.
  - Client pre-check: whole numbers 0–100 000, with an inline `role="alert"` error.
  - Saves through `useUpdateSettings`; the server stays the source of truth.
- AC: AC-16 (UI)
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, react-testing-library
- Depends on: T8
- Acceptance:
  - `/settings/review` shows the field.
  - Saving 0 or 100000 calls PUT.
  - -1, 100001 and 1.5 show the error and send nothing.
- Tests by: implementer (AC-16 UI)
- Verify: `./scripts/agent-check.sh client test related <SettingsProjectContext.tsx>` (filter: `SettingsProjectContext`)

### T13 [client] Trace: "Project context — attached specs" section
- Files: under `client/src/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer/`:
  - `_components/ProjectContextSection/{ProjectContextSection.tsx,styles.ts,index.ts,ProjectContextSection.test.tsx}` (new)
  - `helpers.ts` (+ `splitProjectContextBlock(specs, includedCount)`)
  - `helpers.test.ts` (new or edit)
  - `_components/TraceBody/TraceBody.tsx` (edit)
  - `client/messages/en/runs.json` (edit)
- Change:
  - When `prompt_assembly.project_context` is non-empty, render the section inside Prompt assembly, in place of the plain specs `PromptBlock` (`TraceBody.tsx:107`).
  - Each row shows path, source (agent/skill name), tokens and a status badge with text.
  - Included rows expand to their text, taken from `prompt_assembly.specs`:
    - split on `\n</untrusted>` (unambiguous: content escapes `</untrusted>`, and labels contain no newline after T2);
    - strip each segment's header line;
    - map the segments to the included entries in order.
  - Old traces without `project_context` keep the plain `PromptBlock`; with neither field, nothing is rendered.
- AC: AC-17, AC-18, AC-19 (UI)
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, react-testing-library
- Depends on: T8 (types from T1)
- Acceptance:
  - The AC tests in 1a for T13 pass.
  - Paths and text render as text, never as HTML.
- Tests by: implementer (AC-17, AC-18, AC-19 UI + split helper)
- Verify: `./scripts/agent-check.sh client test related <TraceBody.tsx>` (filter: `ProjectContextSection`, `helpers`), then `./scripts/agent-check.sh client`

### T14 [manual] AC-20 demonstration
- Files: none in the repo (evidence goes into the Implementation log).
- Change:
  1. In a demo repo, add `docs/architecture.md` with the rule "module `api/` does not import `db/` directly", then resync the clone.
  2. Attach the doc to a reviewer in the Context tab.
  3. Open a PR that adds `import … from '../db/…'` under `api/`, and run the review.
- AC: AC-20
- Skills: —
- Depends on: T1–T13
- Acceptance:
  - At least one finding names `docs/architecture.md`, and the trace section shows it `included`.
  - Record the run id, the finding text and the path of a trace screenshot.
  - The model is not deterministic: up to 3 re-runs are allowed, and each one is recorded.
- Tests by: — (verification method: demonstration)
- Verify: main session + user

## 6. Order & dependencies
- Server line (G1): T1 → { T2, T3, T4, T5 } → T6 → T7
- Client line (G2, parallel to G1): T1 → T8 → { T9 → (T10, T11), T12, T13 }
- Last: all → T14

## 7. Test plan
- Tests per AC are derived from the spec (rev 2 wording) and written by the implementer before the code of each task; see table 1a. New files:
  - server: `server/test/context-domain.test.ts`, `server/test/docs-source.test.ts`, `server/test/context.it.test.ts`, `server/test/context-run.it.test.ts`
  - reviewer-core: `reviewer-core/test/prompt.test.ts` (extend)
  - client:
    - `client/src/components/project-context/**/*.test.tsx`
    - `ContextCatalog.test.tsx`, `SettingsProjectContext.test.tsx`
    - `ProjectContextSection.test.tsx`, `RunTraceDrawer/helpers.test.ts`
    - `keys.test.ts` and `AgentEditor.test.tsx` (extend)
  - Test names start with the AC-ID.
- Final checks per touched package:
  - `./scripts/agent-check.sh reviewer-core`
  - `./scripts/agent-check.sh server` (typecheck · unit · arch:check)
  - `./scripts/agent-check.sh client` (typecheck · lint · unit · arch:check)
  - `./scripts/agent-check.sh shared`
- Integration tests (Docker):
  - only `./scripts/agent-check.sh server test context.it.test.ts` and `./scripts/agent-check.sh server test context-run.it.test.ts`;
  - plus one re-run of `skills.it.test.ts` and `reviews.it.test.ts`, because the executor and trace changed.
- e2e: none. AC-20 is a manual demonstration (T14).
- Performance NFRs (p95 ≤ 1 s for 500 files / 5 MB; ≤ 300 ms at run start) are "analysis" in the spec. The implementer records in the Implementation log one timing of the list call on a 500-file temp fixture, and one timing of `resolveForRun` with 10 attached docs (≤ 300 ms); neither is a CI test.

## 8. Decisions, risks, assumptions
- Decisions (user, 2026-12-09):
  - **D1 (Q1 = A)**: search roots come from the env `PROJECT_CONTEXT_ROOTS` (default `specs,docs,insights`). No new dependency. Matches spec rev 2 AC-1 "configured search roots".
  - **D2 (Q2 = A)**: the budget field lives in a new Settings section "Review" (`/settings/review`, added to `SETTINGS_SECTIONS`).
  - **D3 (Q3 = A)**: a "Project Context" sidebar item in the WORKSPACE group of `vendor/ui/nav.ts`. Spec rev 2 corrects the nav fact.
  - **D4 (Q4 = A)**: AC-13 skips a document that does not fit and keeps trying later ones. Budget 8000 with [5000, 4000, 2000] → included, over_budget, included. Matches spec rev 2 AC-13 wording.
  - **D5 (Q5 = A)**: Esc and focus trap are implemented in the `DocPreviewModal` wrapper; `vendor/ui` `Modal` is untouched.
  - Execution mode multi-agent; one PR.
  - Accepted recommendations: R1 (token cache keyed by repoId+path+size+mtime, T6), R2 (run start reads only the attached paths, T6/T7), R3 (two nullable owner FKs + CHECK, T3). R4 (two PRs) rejected.
  - Spec rev 2 (P1–P6) is referenced: AC-13 wording, AC-1 "configured search roots", nav fact, edge cases (file > 2 MB → tokens 0, `missing` at run time; escaped path label), PUT keeps attached paths missing from the clone.
- Risk: js-tiktoken on 5 MB per list call may exceed 1 s. R1's cache mitigates this; the first-call timing goes in the log.
- Risk: clones made with `core.symlinks=false` (`server/src/adapters/git/simple-git.ts:194-197`) check out a symlinked `.md` as a small text file holding its target, so it is listed as a normal doc. This is harmless: the content is the link text and reads stay contained. Older clones with real symlinks are skipped by `isFile()`.
- Assumption: AC-10 on the skill tab measures the skill's own list against the budget, because which documents are dropped depends on the agent. The agent tab uses the full effective set.
- Assumption: drizzle-kit 0.31 emits `NULLS NOT DISTINCT`. If it does not, T3 uses two partial unique indexes.
- Assumption: the `kind/ownerId` path segments under `/repos/:id/context/attachments/…` are a planner choice. The spec only says "read and replace the attachment sets … scoped to a repo".
- Precondition: `/run-plan` starts only after spec rev 2 is `approved` again and this plan is set to `APPROVED`.

## 9. Notes for architecture & security reviewers
- New edge inputs: `:id`, `:kind`, `:ownerId`, `?path=` and the body `paths[]`, all validated with zod.
  - A path is accepted only if it is in the current listing, or already attached (for PUT).
  - Traversal, absolute and non-listed paths → 400.
  - Reads go through `readContainedFile` (realpath containment, regular file, ≤ 2 MB).
- Tenancy: every query is scoped by `workspace_id`. The owner (agent/skill) and the repo are checked against the workspace (A01).
- Untrusted text:
  - Repo markdown reaches the prompt only via `wrapUntrusted` under `INJECTION_GUARD` (unchanged).
  - Labels are repo paths, which an attacker controls; T2 escapes them in `wrapUntrusted`.
  - In the client, paths and text render as React text or through the existing `Markdown` component, never `dangerouslySetInnerHTML`.
- Layering:
  - The new adapter `src/adapters/docs` imports only `modules/context/ports.ts`.
  - `reviews` uses `context/index.ts` (type + compose factory).
  - `context` uses `settings/index.ts` and `container.agentsRepo`.
  - No `container.db` in services; the `arch:check` baseline stays `[]`.
- The executor change must stay non-fatal (AC-14): a resolver failure is logged and the run continues without context.
- The trace adds only per-doc metadata. The full text is already in `prompt_assembly.specs`, so it is stored once.
- `vendor/ui/nav.ts` is extended (one NAV item, one settings section), not forked. `Modal` is untouched.

## Implementation log
<!-- filled by implementer -->
- T1 ✅ 2026-12-09 — files: server/src/vendor/shared/contracts/{platform,trace}.ts, server/test/contracts.test.ts, client/src/vendor/shared (synced); verify: agent-check shared + server test related contracts.test.ts → pass; server full 368 passed, client typecheck pass

- T2 ✅ 2026-12-09 — files: reviewer-core/src/{prompt,index}.ts, reviewer-core/src/review/run.ts, reviewer-core/test/prompt.test.ts, server/src/platform/prompt.ts (re-export type), server/test/prompt-{structured,callers}.test.ts (specs type); verify: agent-check reviewer-core → typecheck + 65 passed

- T3 ✅ 2026-12-09 — files: server/src/db/schema/context.ts, server/src/db/migrations/0018_odd_meteorite.sql + meta (generated; NULLS NOT DISTINCT emitted natively); verify: agent-check server typecheck → pass
- T8 ✅ 2026-12-09 — files: client/src/lib/hooks/{context,core,index,keys,keys.test}.ts, client/src/lib/{project-context,types}.ts; verify: agent-check client test related (keys) → pass, client typecheck pass

- T4 ✅ 2026-12-09 — files: server/src/modules/context/ports.ts, server/src/adapters/docs/index.ts, server/src/adapters/mocks.ts, server/src/platform/{config,container}.ts, server/test/docs-source.test.ts; verify: agent-check server test docs-source → 7 passed; arch + typecheck pass

- T5 ✅ 2026-12-09 — files: server/src/modules/context/{domain,constants}.ts, server/test/context-domain.test.ts; verify: agent-check server test context-domain → 8 passed; arch pass
- T9 ✅ 2026-12-09 — files: client/src/components/project-context/** (DocTypeBadge, DocPreviewModal, ContextAttachTab + AttachRow + tests), client/messages/en/context.json (rewritten); verify: agent-check client test ContextAttachTab DocPreviewModal → 15 passed, typecheck pass
- T10 ✅ 2026-12-09 — files: client/src/app/agents/[id]/_components/AgentEditor/{constants.ts,AgentEditor.tsx,AgentEditor.test.tsx}, client/src/app/skills/_components/SkillsView/{constants.ts,_components/SkillDetail/SkillDetail.tsx,SkillDetail.test.tsx (new)}, messages/en/{agents,skills}.json; verify: agent-check client test AgentEditor SkillDetail → 13 passed
- T11 ✅ 2026-12-09 — files: client/src/app/repos/[repoId]/context/{page.tsx,_components/ContextCatalog/*}, client/src/vendor/ui/nav.ts (NAV item; also the `review` settings section for T12); verify: agent-check client test ContextCatalog → 3 passed, typecheck pass

- T6 ✅ 2026-12-09 — files: server/src/modules/context/{repository,service,routes,compose,index,helpers}.ts, server/src/modules/index.ts, server/src/modules/settings/{compose,index}.ts, server/test/context.it.test.ts; verify: agent-check server test context.it.test.ts → 16 passed; typecheck + arch pass
- T12 ✅ 2026-12-09 — files: client/src/app/settings/[section]/_components/SettingsView/{SettingsView.tsx,constants.ts,_components/SettingsProjectContext/*}, client/messages/en/settings.json (nav.ts section added in T11); verify: agent-check client test SettingsProjectContext → 3 passed, typecheck pass
- T13 ✅ 2026-12-09 — files: client/.../RunTraceDrawer/{helpers.ts,helpers.test.ts (new),_components/ProjectContextSection/*,_components/TraceBody/TraceBody.tsx}, client/messages/en/runs.json; verify: agent-check client test ProjectContextSection → 5 passed; final `agent-check client` → typecheck, lint, 217 tests, arch all green

- T7 ✅ 2026-12-09 — files: server/src/modules/reviews/{run-executor,service,compose}.ts, server/test/context-run.it.test.ts; verify: agent-check server → typecheck, 383 unit passed, arch; context-run.it 9 passed; context.it 16, skills.it 7, reviews.it 10 passed
- G1 timings (NFR, analysis): list of 500 x ~10 KB md files cold 415 ms / warm 8 ms; resolveForRun with 10 attached docs 6 ms

## Implementation log — fix round 1
- F1 ✅ 2026-12-09 (R1-1) — files: server/src/modules/context/repository.ts (pg_advisory_xact_lock per repo+owner), client/src/lib/hooks/context.ts (mutation scope + stale-response guard), server/test/context.it.test.ts, client/src/lib/hooks/context.test.tsx; verify: context.it 18 passed, hooks/context.test 1 passed
- F2 ✅ 2026-12-09 (R1-2) — files: server/src/modules/context/{service,compose}.ts (readable flag, cache stores null for unreadable), server/test/{context-service.test.ts (new),context.it.test.ts}; verify: context-service 2 passed, context.it passed
- F3 ✅ 2026-12-09 (R1-3) — files: server/src/adapters/docs/index.ts (strict TextDecoder on raw bytes), server/src/platform/contained-read.ts (new readContainedBytes; readContainedFile unchanged in behaviour), server/test/docs-source.test.ts; verify: docs-source 10 passed
- F4 ✅ 2026-12-09 (R1-4) — files: server/src/modules/context/{ports,service}.ts, server/src/adapters/{docs/index,mocks}.ts (new port method statMarkdown; unreadable subfolders skipped; one listing per request), tests as F2/F3; verify: as above
- F5 ✅ 2026-12-09 (R1-7, AC-22) — files: client/src/app/repos/[repoId]/context/_components/ContextCatalog/{ContextCatalog.tsx,styles.ts,ContextCatalog.test.tsx}, client/messages/en/context.json; verify: ContextCatalog 4 passed
- F6 ✅ 2026-12-09 (R1-6) — files: server/src/platform/config.ts, server/.env.example; verify: server typecheck pass
- Final: server (typecheck, 388 unit, arch) · client (typecheck, lint, 219, arch) · shared in sync · context.it 18 · context-run.it 9 — all green

## Implementation log — fix round 2

- F7 ✅ 2026-12-09 — R2-1: service.ts `file()` rejects non-normalized paths; adapters/docs/index.ts `statMarkdown` requires relative(realRoot,target)===rel; tests: context-service, docs-source, context.it; verify: server test related → pass
- F8 ✅ 2026-12-09 — R2-2: hooks/context.ts owner key not invalidated while a newer save is pending; test in hooks/context.test.tsx
- F9 ✅ 2026-12-09 — R2-3: hooks/context.ts keeps last server-confirmed set per save burst, restored on final failure; test A fails + B fails
- F10 ✅ 2026-12-09 — R2-5: ContextCatalog footer hidden in error state; test in ContextCatalog.test.tsx
- F11 ✅ 2026-12-09 — R2-6: service setAttachments builds the response from the saved paths; regression in context.it
- Final: server ✅ (389 unit, arch) · client ✅ (222) · shared ✅ · context.it + context-run.it ✅ 28 passed

## Implementation log — fix round 3

- F12 ✅ 2026-12-09 — R3-1: adapters/docs/index.ts `read()` now runs `statMarkdown` first (no symlink on the path, realpath rel == requested, regular file) and the 2 MB cap, so every reader (run, preview, listing token count) is covered; tests: docs-source.test.ts "R3-1" (symlink to .git/config, file symlink, symlinked dir), context-run.it "R3-1/AC-14" (attached path swapped for a symlink -> missing, target text absent from the trace)
- F13 ✅ 2026-12-09 — R3-2: hooks/context.ts: removed `confirmed`/`burstOpen` refs; on error, if no newer save is pending, `invalidateQueries(owner key)` (server set is the truth); optimistic update, per-owner scope, R1-1/R2-2 guards kept; tests: hooks/context.test.tsx R2-3 (now: UI shows server set, no refetch while a newer save is pending) + new R3-2 (repo A failure never touches repo B's key), ContextAttachTab AC-21 (refetch after failure)
- F14 ✅ 2026-12-09 — R3-3: adapters/docs/index.ts listing walks subfolders in parallel with readdir/lstat behind a 24-slot limiter; result sorted; unreadable-subfolder skip kept; no caching. Timing (500 md x 10 KB in 50 folders + 200 empty folders, warm temp dir): list 5.9 ms (earlier G1 cold figure: 415 ms; not strictly comparable, different cache state). Test: docs-source.test.ts "R3-3"
- F15 ✅ 2026-12-09 — R3-6: service.ts token cache is LRU (hit re-inserted, oldest evicted at capacity instead of clear()); test context-service.test.ts "R3-6"
- Final: server ✅ (typecheck, 392 unit, arch) · client ✅ (typecheck, lint, 223, arch) · shared ✅ in sync · context.it + context-run.it ✅ 29 passed
- Note: `agent-check.sh <pkg> test <file>` paths are relative to the package (`test/x.test.ts`); `server/test/x` matches nothing and passes vacuously (passWithNoTests).


## Implementation log — T14 (AC-20 demonstration, 2026-12-09)
- Setup: `docs/architecture.md` (Rule 1 "Routes never touch the database directly") pushed to `main` of 123QWQ123/dev-digest (43340f1, user allowed); clone resynced with `POST /repos/:id/resync` (note: `POST /repos/:id/refresh` only fetches, it does not move the checkout); doc listed (236 tokens, type `docs`) and attached to Security Reviewer (deepseek/deepseek-v4-flash) for this repo.
- Violating PR: #12 `demo/t14-route-imports-db` (2c5af3f) — `GET /repos/:id/stats` in `server/src/modules/repos/routes.ts` imports `drizzle-orm` + `db/schema` and queries `app.container.db`.
- Run 1 `95272ed2-9207-4c2d-b66a-4798944e9bd8`: trace `project_context` = docs/architecture.md `included`, `specs_read` = [docs/architecture.md], log "Project context: 1 included, 0 dropped … 236 tokens". Finding cites "Architecture Rule 1" but not the path → not enough for AC-20.
- Rerun 1 `799c360b-f6d7-4954-9654-2bef58980ecf`: cites "architecture Rule 1 (Routes never touch the database directly)", no path.
- Rerun 2 `4db2112f-60d7-42ed-9655-1cc262307044`: WARNING "Route directly queries the database, violating architecture Rule 1" — rationale: "This violates the architecture invariant (docs/architecture.md Rule 1) which requires routes to never touch the database directly." Trace: docs/architecture.md `included`. → **AC-20 met** (2 re-runs of 3 allowed).
- Evidence is the run trace via `GET /runs/<run id>/trace` (no screenshot taken).

## Run state
- Commit policy: per group and fix round (no push)
- Branch: chore/sdd-agents (user choice)
- Base: 68306ee (feature diff base = plan commit; earlier branch commits are SDD tooling, not this feature)
- Phase: done
- Round: 4 (user allowed rounds past the limit of 2; round 4 = last)
- Round 1 start: 77612eb
- Round 2 start: 660b4d6
- Round 3 start: a0ef95a
- Round 4 start: 2946b59
- Groups: G0 ✅ e44fe11 · G2 ✅ 6d9fbce · G1 ✅ (next commit)

## Review round 1
Sources: architecture-reviewer (0 findings; 2 low-confidence notes on mirrored budget constants, accepted as planned) · /code-review medium 68306ee..77612eb.
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R1-1 | /code-review | major | server/src/modules/context/repository.ts:88 | new | concurrent PUTs race in delete+insert (500 on unique, merged sets); client fires overlapping saves, stale onSuccess overwrites cache | fix | closed (fix round 1, 660b4d6) |
| R1-2 | /code-review | major | server/src/modules/context/service.ts:212 | new | unreadable docs (>2 MB, non-UTF-8) listed and shown attachable/included in preview, but always missing at run time | fix | closed (fix round 1, 660b4d6) |
| R1-3 | /code-review | major | server/src/adapters/docs/index.ts:35 | new | U+FFFD used as invalid-UTF-8 proxy rejects valid docs containing that character | fix | closed (fix round 1, 660b4d6) |
| R1-4 | /code-review | major | server/src/modules/context/service.ts:191 | new | every request (preview, each PUT twice) walks the whole clone; one unreadable subfolder fails everything with 422 | fix | closed (fix round 1, 660b4d6) |
| R1-5 | /code-review | minor | client/src/lib/hooks/context.ts:64 | new | budget/skill-link changes don't invalidate contextAttachmentsAll (stale warning ≤ 30 s) | defer (user) | follow-up |
| R1-6 | /code-review | minor | server/src/platform/config.ts:42 | new | PROJECT_CONTEXT_ROOTS inserted between LOG_LEVEL comment and field; missing in server/.env.example | fix (user) | closed (fix round 1, 660b4d6) |
| R1-7 | user (L05 video) | major | client/src/app/repos/[repoId]/context | new | spec rev 3 AC-22: catalog footer "N files · ≈ T tokens total" | fix | closed (fix round 1, 660b4d6) |


## Review round 2
Sources: architecture-reviewer re-review (0 findings) · /code-review medium on the fix-round-1 files.
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R2-1 | /code-review | major | server/src/modules/context/service.ts:78 | new (regression of R1-4) | `file()` accepts `docs/../README.md` — any .md in the clone, not only listed docs | fix | closed (fix round 2, a0ef95a) |
| R2-2 | /code-review | major | client/src/lib/hooks/context.ts:75 | new (regression of R1-1) | older save's invalidate refetches own key → UI flicks back to older set while a newer save is pending | fix | closed (fix round 2, a0ef95a) |
| R2-3 | /code-review | major | client/src/lib/hooks/context.ts:69 | new (regression of R1-1) | two queued saves both fail → rollback restores the first save's unsaved optimistic set | fix | closed (fix round 2, a0ef95a) |
| R2-4 | /code-review | minor | server/src/adapters/docs/index.ts:49 | new | case-variant path on case-insensitive FS → 400 (likely intended) | defer (user) | follow-up |
| R2-5 | /code-review | minor | client/src/app/repos/[repoId]/context/_components/ContextCatalog/ContextCatalog.tsx:90 | new | stale footer rendered under the error state | fix (user) | closed (fix round 2, a0ef95a) |
| R2-6 | /code-review | minor | server/src/modules/context/repository.ts:95 | new | concurrent PUTs (two tabs) may each return the other's set; response built after commit, outside the lock | fix (user) | closed (fix round 2, a0ef95a) |


## Review round 3
Sources: architecture-reviewer re-review (0 findings) · /code-review medium on the fix-round-2 files.
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R3-1 | /code-review | major (security) | server/src/modules/context/service.ts:161 | new (since G1) | run-time read follows a symlink inside the clone (e.g. to .git/config) and injects its target into the prompt/trace; listing and preview reject symlinks | fix | closed (fix round 3, 2946b59) |
| R3-2 | /code-review | major | client/src/lib/hooks/context.ts:59 | new (regression of R2-3) | rollback snapshot/burst refs are per hook instance, not per key → repo switch / remount restores the wrong set | fix (simplify: refetch server set on failure, no snapshots) | closed (fix round 3, 2946b59) |
| R3-3 | /code-review | major | server/src/adapters/docs/index.ts:14 | new | sequential full-clone walk (every folder, not only roots) on each list/GET/PUT — NFR p95 at risk on large repos | fix | closed (fix round 3, 2946b59) |
| R3-4 | /code-review | minor | server/src/modules/context/service.ts:159 | new | resolveForRun reads all docs at once (no READ_CONCURRENCY batching) | defer (user) | follow-up |
| R3-5 | /code-review | minor | client/src/app/repos/[repoId]/context/_components/ContextCatalog/ContextCatalog.tsx:31 | new | a failed background refetch hides already-loaded data behind the error state | defer (user) | follow-up |
| R3-6 | /code-review | minor | server/src/modules/context/service.ts:234 | new | token cache clears fully at 20k entries (thrash) instead of LRU eviction | fix (user) | closed (fix round 3, 2946b59) |


## Review round 4
Sources: architecture-reviewer re-review (0 findings) · /code-review medium on the fix-round-3 files. Round limit exhausted; the user accepted all as known issues.
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R4-1 | /code-review | major | client/src/lib/hooks/context.ts:77 | new | owner A's successful save refetches owner B's key while B's save is pending → B's tick flickers back until B's response | defer (user) | follow-up |
| R4-2 | /code-review | minor (security) | server/src/adapters/docs/index.ts:89 | new | TOCTOU between statMarkdown and readContainedBytes: a swap to an in-clone symlink between the calls is followed | defer (user) | follow-up |
| R4-3 | /code-review | minor | server/src/adapters/docs/index.ts:18 | new | limiter release/wake gap lets concurrency exceed FS_CONCURRENCY | defer (user) | follow-up |
| R4-4 | /code-review | minor | server/src/modules/context/service.ts:159 | new (= R3-4) | resolveForRun reads all docs at once | defer (user) | follow-up |
| R4-5 | /code-review | minor | server/src/modules/context/service.ts:83 | new | preview of a deleted listed doc returns 400 invalid_path instead of 404 | defer (user) | follow-up |
| R4-6 | /code-review | minor | client/src/lib/hooks/context.ts:61 | new | save hook has no guard for missing repoId/ownerId | defer (user) | follow-up |

## Follow-ups
- R1-5 minor — invalidate `contextAttachmentsAll` after budget / agent-skill changes (deferred by the user)
- workflow-retro skill (L05 lab checklist) — to be done after this run (user decision)
- R2-4 minor — case-variant paths on case-insensitive FS return 400 (deferred by the user; client only uses listing paths)
- ~~R3-4 minor — batch run-time doc reads by READ_CONCURRENCY~~ fixed in round 5 (R5-2)
- R3-5 minor — show the catalog error state only when there is no data (deferred by the user)
- R4-1 major — skip refetching other owners' keys while their save is pending (`isMutating` per owner key) (accepted as known issue by the user)
- ~~R4-2 minor/security — stat→read TOCTOU in `FsProjectDocsSource.read`~~ fixed in round 5 (R5-5)
- R4-3 minor — hand the limiter slot directly to the waiter
- R4-5 minor — 404 for a well-formed path whose file vanished
- R4-6 minor — guard `useSetContextAttachments` against missing repoId/ownerId
- R5-4 — budget vs the model's context window: a new requirement (spec change), not a bug
- PRSR (2026-12-09, /pr-self-review majors deferred by the user):
  - `project_context_attachments.workspace_id`: no index + duplicates `repos.workspace_id` (drift possible) — drop it or composite FK; needs a migration (`server/src/db/schema/context.ts:142`)
  - `client/src/lib/project-context.ts` constants → SettingsProjectContext `constants.ts`; `parseBudget` without a colocated `helpers.test.ts`
  - budget validation/default rule in `settings/compose.ts:39` → settings domain; `context/helpers.ts` imports types from `repository.ts`
  - nested ternary for tabs in `AgentEditor.tsx:28`
  - RTL tests: React Query internals in `lib/hooks/context.test.tsx`, `document.querySelector` in `ProjectContextSection.test.tsx:80`, 9 tests in `ContextAttachTab.test.tsx`
  - `as unknown as Json[]` in `server/test/context-run.it.test.ts:165`; minors in `.devdigest/pr-self-review/report.md`
  - add `workflow-retro` to pr-self-review `notReviewSkills`
  - PRSR re-run after R6-1: link the budget validation error to the input via `aria-describedby` (`SettingsProjectContext.tsx:61`); merge the R6-1 tests into one flow / MSW instead of hook mocks (`SettingsProjectContext.test.tsx`); `style={s.x}` vs Tailwind is a false positive (project-wide convention)

## Review round 5 (external cross-model review, 2026-12-09)
round 5 start: 6355657

| ID | Sev | Finding | Decision |
|---|---|---|---|
| R5-1 | medium | `wrapUntrusted` escapes only the exact `</untrusted>`; `</UNTRUSTED>`, `</untrusted >` pass (`reviewer-core/src/prompt.ts:49`) | fix |
| R5-2 | medium | `resolveForRun` reads all docs in one unbounded `Promise.all` (`server/src/modules/context/service.ts:159`); was R3-4 | fix (user) |
| R5-3 | low | trace shows no doc text when the block does not split; helper comment promises the raw block (`ProjectContextSection.tsx:58`, `RunTraceDrawer/helpers.ts:38`); AC-18 | fix |
| R5-4 | — | budget (0–100 000) ignores the model's context window | defer — new requirement, spec change |
| R5-5 | low | stat→read TOCTOU in `FsProjectDocsSource.read` (`server/src/adapters/docs/index.ts:85`); was R4-2 | fix (user) |

## Implementation log — fix round 5

- R5-1 ✅ reviewer-core/src/prompt.ts `wrapUntrusted` escapes `</untrusted\s*>` case-insensitively; tests reviewer-core/test/prompt.test.ts "R5-1: …" (5 variants + unchanged output), client helpers.test.ts "R5-1: closing-tag variants…" (splitter unaffected)
- R5-2 ✅ server/src/modules/context/service.ts `resolveForRun` reads in READ_CONCURRENCY=16 batches (same scheme as listDocs; order/statuses unchanged); test server/test/context-service.test.ts "R5-2: resolveForRun reads at most 16 documents at once…"
- R5-3 ✅ client RunTraceDrawer ProjectContextSection.tsx renders the raw specs block (`role=group`, label `trace.projectContext.rawBlock` in messages/en/runs.json) when the split fails; tests ProjectContextSection.test.tsx "R5-3: …" (2)
- R5-5 ✅ server/src/adapters/docs/index.ts `read` opens with O_NOFOLLOW, fstat on the handle, reads from it, always closes; tests server/test/docs-source.test.ts "R5-5: …" (swap-to-symlink race, regular file)
- Checks: reviewer-core ✅ (72) · server ✅ (395, arch) · client ✅ (227, arch); shared unchanged

## Review round 6 (/pr-self-review, 2026-12-09)
round 6 start: eedef3d · verdict PASS @ 52b36f1c (critical 0 · major 11 · minor 13)

| ID | Sev | Finding | Decision |
|---|---|---|---|
| R6-1 | major | Settings budget form ignores loading/error: while settings load or after a failed GET the input shows the default 8000 and Save overwrites the saved budget (`SettingsProjectContext.tsx:21`) | fix |
| R6-* | major/minor | other PRSR findings | defer → Follow-ups |

## Implementation log — verify gaps

- V-1 ✅ 2026-12-09 — reviewer-core/src/prompt.ts `wrapUntrusted` label regex now also replaces `&` with `_`; test prompt.test.ts "AC-15: an ampersand in the label is neutralised too"; client splitter splits on the closing tag (unaffected), server tests green
- V-2 ✅ 2026-12-09 — tests only: ContextCatalog.test.tsx asserts exactly one h1; new client/src/components/app-shell/helpers.test.ts (`/repos/x/context` -> "context", NAV WORKSPACE contains "context"); no product change
- Final: reviewer-core ✅ (66) · server ✅ (392 unit, arch) · context-run.it ✅ 10 passed · client ✅ (224)

## Run summary
| Item | Value |
|---|---|
| Execution mode | multi-agent: G0 (T1) → G1 (T2–T7) ‖ G2 (T8–T13), one PR, branch chore/sdd-agents |
| Agent runs | implementer ×7 (3 groups + 3 fix rounds + 1 verify-gap round) · architecture-reviewer ×4 · /code-review (medium) ×4 · plan-verifier ×1 (+1 re-check) |
| Review rounds | 4 (limit 2; rounds 3–4 allowed by the user) |
| Findings | 25 from reviews + 2 from plan-verifier: fixed 17 (incl. AC-22 from the L05 video) · deferred 10 (follow-ups) · architecture-reviewer: 0 in every round |
| Regressions introduced by fixes | 4 (R2-1, R2-2, R2-3 from round 1; R3-2 from round 2) — the optimistic-save hook converged only after simplifying to "refetch on failure" |
| AC coverage | 22/22 met (AC-20 by demonstration, T14, run 4db2112f) |
| Spec | rev 4 (rev 2 planner proposals, rev 3 AC-22, rev 4 AC-21 wording); status `implemented` after the AC-20 demonstration (T14, run 4db2112f) |
| Checks (final) | reviewer-core 66 ✅ · server 392 + it (context 19, context-run 10, skills 7, reviews 10) ✅ · client 224 ✅ · arch ✅ · shared in sync ✅ |
| Commits | e44fe11 · 6d9fbce · 77612eb · 660b4d6 · a0ef95a · 2946b59 · 77e7ba0 · 2a393b0 (+ this summary) |
| Lessons | `agent-check.sh … test <file>` passes vacuously on non-matching paths (some early it-runs were empty); implementer skipped skills in fix round 2 — name them explicitly in fix prompts |

## Implementation log — fix round 6
- R6-1 ✅ 2026-12-09 — `SettingsProjectContext.tsx` (Skeleton while loading, ErrorState+Retry on error, form only with settings.data), `messages/en/settings.json` (review.loadError); tests "R6-1: while settings load…", "R6-1: a failed settings load…", "R6-1: loaded settings with a saved budget…"; client check green (230)
