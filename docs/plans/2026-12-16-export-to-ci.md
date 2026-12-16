# Development Plan: Export to CI (L07 feature B)

- Status: IN PROGRESS        <!-- DRAFT → APPROVED (by user) → IN PROGRESS → DONE / BLOCKED -->
- Revision: 1
- Date: 2026-12-16
- Modules: server | client (+ shared contracts; `agent-runner/` read-only)
- Spec: `specs/2026-12-16-export-to-ci.md` (SPEC-09, Status approved, rev 2)
- Source assignment (for plan-verifier): `~/Downloads/L07 — Multi-agent + Observability + Memory _ Notion.pdf` pp. 14–17, 24, 29–33
- Execution mode: multi-agent   <!-- fixed by the user 2026-12-16; main session confirms when setting APPROVED -->
- Worktree: `../devdigest-ci`, branch `feat/export-to-ci`, API 3011 / web 3010, DB `devdigest_ci` (same Postgres; never `docker compose down -v`)

## L07 course exceptions (read first — they override the default implementer workflow)
1. **No tests are written in this plan.** The implementer writes NO test files (spec non-goal, SPEC-09 "Non-goals").
   "Tests by" on every task = `none (L07 exception)`. Section 7 still names the test each AC would get later.
2. **Green gates** = typecheck, lint, arch:check and the EXISTING tests: `./scripts/agent-check.sh server full`,
   `./scripts/agent-check.sh client full`, `./scripts/check-shared.sh`. `agent-runner/` is not edited; if it is built
   (`cd agent-runner && pnpm build`) for the manual demo, also run `cd agent-runner && pnpm typecheck && pnpm test`.
3. **plan-verifier** marks "no test" as *deliberately deferred (L07)*, not as a failure; an AC is judged on its
   implementation `path:line` (and on the manual demo for AC-46 / AC-52).
4. **Review chain** inside `/run-plan`: implementers → `architecture-reviewer` → fix loop (≤ 2 iterations, ≤ 2 fix
   subagents) → `plan-verifier` last. No `/code-review` inside run-plan. The user runs `/pr-self-review` before the PR.
5. **Maximally simple**: no new abstractions, no new dependencies, nothing that no AC needs.

## 0. Execution mode
- Recommended / chosen: **multi-agent, 3 implementers, sequential** — 14 tasks across server + client with a shared
  contract change and a migration; the client groups need the synced contracts, and the CI tab reuses the CI Runs table,
  so the groups run one after another (no parallelism gain, but each agent loads only its package's skills and file
  ownership is disjoint).
- Multi-agent grouping (file ownership is disjoint between groups):
  - **G1 = T1–T8 [shared + server + server docs]** — contracts, migration, GitHub adapter, `ci` module (export,
    install, zip, ingest, reads), stats exclusion, `server/README.md`.
  - **G2 = T9–T11 [client, after G1]** — `lib/hooks/ci.ts`, query keys, ALL `messages/en/ci.json` keys,
    `components/ci/CiRunsTable`, `/ci` page, `nav.ts`.
  - **G3 = T12–T13 [client, after G2]** — agent editor CI tab + Export wizard.
  - → `architecture-reviewer` → fix rounds (≤ 2) → `plan-verifier`.
- Single-agent pass (not chosen): T1 → … → T13 in one implementer run; cheaper in hand-offs, but one context would have
  to hold both server and client skill sets (≈ 14 skills).

## 1. Goal & done criteria
Export one DevDigest agent to one imported GitHub repository as a reviewable PR on `devdigest/ci` (or a zip): manifest
validated by `AgentManifest`, effective skills, empty `memory.jsonl`, the bundled `agent-runner`, and a least-privilege
SHA-pinned workflow that keeps `OPENROUTER_API_KEY` in GitHub Secrets. Finished CI runs are pulled back from GitHub
(no inbound endpoint) into `agent_runs` (`source='ci'`) + `ci_runs` and shown on a CI Runs page and on the agent's CI
tab; CI runs never leak into local stats or the PR view. Done = every AC in 1a is implemented with `path:line`
evidence, green gates pass, and AC-46 / AC-52 are demonstrated by hand.

## 1a. Traceability (AC → task → test → commit)
Tests column = the test a later test-writer adds (L07: none written now).

| AC-ID | Tasks | Test(s) that verify it (deferred, L07) | Commit |
|---|---|---|---|
| AC-1 | T12 | `AgentEditor.test.tsx` — "AC-1: CI tab after Stats, ?tab=ci" | |
| AC-2 | T12, T13 | `ExportWizard.test.tsx` — "AC-2: Add to CI opens modal on Target" | |
| AC-3 | T13 | `ExportWizard.test.tsx` — "AC-3: three disabled 'soon' cards" | |
| AC-4 | T13 | `ExportWizard.test.tsx` — "AC-4: Continue disabled until repo picked" | |
| AC-5 | T4, T5, T13 | `server/test/ci-domain.test.ts` — "AC-5: file list" | |
| AC-6 | T4 | `ci-domain.test.ts` — "AC-6: manifest passes AgentManifest" | |
| AC-7 | T5, T13 | `ci.it.test.ts` "AC-7: preview flags provider"; `ExportWizard.test.tsx` | |
| AC-8 | T4 | `ci-domain.test.ts` — "AC-8: memory.jsonl is empty" | |
| AC-9 | T4 | `ci-domain.test.ts` — "AC-9: on: pull_request only" | |
| AC-10 | T4 | `ci-domain.test.ts` — "AC-10: permissions" | |
| AC-11 | T4 | `ci-domain.test.ts` — "AC-11: runner + secrets env" | |
| AC-12 | T4 | `ci-domain.test.ts` — "AC-12: every non-comment uses: is a 40-hex SHA" | |
| AC-54 | T4 | `ci-domain.test.ts` — "AC-54: no step uses review-action" | |
| AC-62 | T4 | `ci-domain.test.ts` — "AC-62: commented placeholder line" | |
| AC-13 | T4 | `ci-domain.test.ts` — "AC-13: upload-artifact if: always()" | |
| AC-14 | T13 | `ExportWizard.test.tsx` — "AC-14: editable monospace workflow" | |
| AC-55 | T5, T13 | `ci.it.test.ts` — "AC-55: install commits edited workflow verbatim" | |
| AC-15 | T13 | `ExportWizard.test.tsx` — "AC-15: Post results as options" | |
| AC-56 | T4 | `ci-domain.test.ts` — "AC-56: DEVDIGEST_POST_AS" | |
| AC-16 | T13 | `ExportWizard.test.tsx` — "AC-16: Fail CI on preset" | |
| AC-50 | T13 | `ExportWizard.test.tsx` — "AC-50: saves ci_fail_on before regenerating" | |
| AC-17 | T13 | `ExportWizard.test.tsx` — "AC-17: trigger chips" | |
| AC-18 | T13 | `ExportWizard.test.tsx` — "AC-18: secrets list + note" | |
| AC-19 | T5 | `ci.it.test.ts` — "AC-19: one commit on devdigest/ci + PR" (MockGitHubClient) | |
| AC-53 | T13 | `ExportWizard.test.tsx` — "AC-53: PR link new tab" | |
| AC-20 | T4, T5 | `ci.it.test.ts` — "AC-20: never writes default branch" | |
| AC-21 | T5 | `ci.it.test.ts` — "AC-21: reuses open PR" | |
| AC-22 | T13 | `ExportWizard.test.tsx` — "AC-22: Install disabled while pending" | |
| AC-23 | T5, T13 | `ci.it.test.ts` "AC-23: 502 ci_install_failed"; `ExportWizard.test.tsx` alert + Retry | |
| AC-57 | T5 | `ci.it.test.ts` — "AC-57: failed install records no row" | |
| AC-24 | T5, T13 | `ci.it.test.ts` — "AC-24: zip, no GitHub call, no row" | |
| AC-25 | T5, T13 | `ci.it.test.ts` — "AC-25: runner_missing flag" | |
| AC-26 | T2, T5 | `ci.it.test.ts` — "AC-26: one installation row, version, upsert" | |
| AC-27 | T5, T6 | inspection: `CiDeps` has no secrets/llm (`ci/compose.ts`) | |
| AC-58 | T3, T5, T6 | `ci.it.test.ts` — "AC-58: no token in responses/rows"; inspection of log lines | |
| AC-28 | T3, T6, T11, T12 | `ci.it.test.ts` — "AC-28: refresh lists completed runs + downloads artifact" | |
| AC-29 | T6 | `ci-ingest.test.ts` — "AC-29: schema / repo id / PR / agent mismatch → skipped" | |
| AC-59 | T6, T11 | `CiRunsView.test.tsx` — "AC-59: skipped notice" | |
| AC-30 | T2, T6 | `ci.it.test.ts` — "AC-30: agent_runs source=ci + ci_runs row" | |
| AC-31 | T2, T6 | `ci.it.test.ts` — "AC-31: re-ingest adds no rows" | |
| AC-32 | T6 | `ci.it.test.ts` — "AC-32: no artifact → no_result row" | |
| AC-33 | T6, T11 | `ci.it.test.ts` + `CiRunsView.test.tsx` — "AC-33: per-installation warning" | |
| AC-34 | T5, T6 | inspection: `ci/routes.ts` has no inbound result route | |
| AC-35 | T11 | `nav` / sidebar test — "AC-35: CI Runs last in GLOBAL" | |
| AC-36 | T10 | `CiRunsTable.test.tsx` — "AC-36: columns" | |
| AC-37 | T4, T10 | `ci-domain.test.ts` "AC-37: verdict"; `CiRunsTable.test.tsx` text labels | |
| AC-38 | T6, T11 | `ci.it.test.ts` — "AC-38: newest first, ≤ 100" | |
| AC-39 | T11 | `CiRunsView.test.tsx` — "AC-39: empty state" | |
| AC-40 | T11 | `CiRunsView.test.tsx` — "AC-40: skeleton" | |
| AC-60 | T11 | `CiRunsView.test.tsx` — "AC-60: error + Retry" | |
| AC-41 | T11 | `CiRunsView.test.tsx` — "AC-41: Refreshing… disabled" | |
| AC-42 | T6, T12 | `CiTab.test.tsx` — "AC-42: installations list" | |
| AC-51 | T12 | `CiTab.test.tsx` — "AC-51: not exported state" | |
| AC-43 | T6, T12 | `CiTab.test.tsx` — "AC-43: runs minus agent, ≤ 20" | |
| AC-44 | T12 | `CiTab.test.tsx` — "AC-44: Fail CI on selector + note" | |
| AC-45 | T12, T13 | `CiTab.test.tsx` — "AC-45: Update CI config preselects repo" | |
| AC-46 | T4, T5 (+ manual) | demonstration (section 7 "Manual demo") | |
| AC-52 | T6 (+ manual) | demonstration (section 7 "Manual demo") | |
| AC-47 | T10 | `CiRunsTable.test.tsx` — "AC-47: job link new tab, noopener noreferrer" | |
| AC-48 | T4 | `ci-domain.test.ts` — "AC-48: fork if: condition" | |
| AC-49 | T6 (by construction) | `ci.it.test.ts` — "AC-49: CI run absent from /pulls/:id/runs, PR cost, latest review" | |
| AC-61 | T7 | `ci.it.test.ts` — "AC-61: agent + skill stats exclude source=ci" | |

Spec edge cases → coverage: no skills → T4 (`skills: []`, no skill files); duplicate skill slugs → T4 (`-2` suffix);
unsafe agent name → T4 slug `[a-z0-9-]`; old `devdigest/ci` branch without PR → T5 (commitFiles updates branch, new PR);
token lacks `workflow` scope → T5 (502 → AC-23); run in progress → T3 (`status: completed` only); runner posts but
GitHub post fails → T4 verdict "blocked" (accepted limitation); expired artifact → T3 (`expired`/410 → null) + T6
(AC-32); PR not imported → T6 (`pr_id` null) + T10 (`#n` only); agent deleted → T2 FKs (installation cascade, ci_runs
kept via `agent_run_id`, agent name "—"); fork PR → T4 (AC-48); user drops `permissions` → T5 (verbatim, non-goal);
double click Install/Refresh → T13/T11 disabled state + T2 unique index; many installations → T6 per-installation
loop with isolated failures.

## 2. Scope
- In scope: Part 1 (export wizard, preview, configure, install PR / zip, installation record) and Part 2 (pull ingest,
  CI Runs page + nav item, agent CI tab, CI exclusion from local stats / PR view), one migration, three GitHub port
  methods, `server/README.md` PAT scopes (D12). One PR.
- Out of scope: any `agent-runner/` source change (D3); `CiResultArtifact` change; inbound endpoint; background
  scheduler; CI Runs filters / pagination; drift detection; uninstall; YAML validation of the edited workflow; GitHub
  App; reading GitHub Secrets; other CI targets; any test file (L07); everything owned by feature A (multi-run service,
  `agentIds[]`, finding attribution, PR page / PR findings feed, "Multi-Agent Review" nav item).

## 3. Context read
| Source | Key constraint / fact |
|---|---|
| `specs/2026-12-16-export-to-ci.md` | 62 ACs (AC-1…AC-62), D1–D12, ownership table, non-goals incl. "no tests in L07" |
| `specs/2026-12-16-export-to-ci.research.md` | port has `commitFiles`/`openPullRequest`/`findOpenPr`; no Actions methods; `fflate` in server; upstream finish used tags, not SHAs |
| `~/.claude/plans/cryptic-plotting-quiche-…md` | L07: two worktrees, merge A → B, separate ports/DB, B owns `ci/`, CI Runs nav, CI tab |
| `CLAUDE.md` | shared is copied (server canonical + `check-shared.sh --fix`); API 127.0.0.1 only; never `down -v` |
| `server/INSIGHTS.md` (2026-11-27 compose entry) | route → `compose.ts` → service → repository; services get repo as 2nd ctor arg, never `db`; arch baseline `[]` |
| `server/INSIGHTS.md` (2026-11-27 effectiveSkills) | skills reaching the prompt = `AgentsRepository.effectiveSkills` only |
| `server/INSIGHTS.md` (2026-11-27 contracts) | grep `vendor/shared/contracts/` before inventing; same-name schema breaks `export *` (TS2308) |
| `server/INSIGHTS.md` (2026-12-10 error handler) | global handler echoes `e.message` of non-`AppError` → services throw fixed-message `AppError`s |
| `server/INSIGHTS.md` (2026-12-15 failure reasons) | never log/store provider text; log fixed reason codes |
| `server/INSIGHTS.md` (2026-12-13 drizzle-kit) | `pnpm db:generate` hangs without TTY on possible renames; non-interactive workaround recorded there |
| `server/INSIGHTS.md` (2026-12-09 agent-check paths) | `agent-check.sh server test <file>` takes package-relative paths |
| `client/INSIGHTS.md` (2026-11-27 keys) | query keys only in `lib/hooks/keys.ts`; pages never `useQueryClient` |
| `client/INSIGHTS.md` (2026-11-27 ApiError) | UI imports `ApiError` from `@/lib/api-error`, never `@/lib/api` |
| `client/INSIGHTS.md` (2026-11-27 shared import) | client may only `import type` from `@devdigest/shared` |
| `client/INSIGHTS.md` (2026-12-10 role=status) | keep `role="status"` regions mounted, change text |
| `client/INSIGHTS.md` (2026-11-28 cross-route) | a component used by two routes goes to `src/components/` |
| `agent-runner/README.md`, `agent-runner/CLAUDE.md` | bundle = `pnpm build` → `dist/index.js`; env `OPENROUTER_API_KEY`, `GITHUB_TOKEN`, `GITHUB_REPOSITORY`, `PR_NUMBER`, `DEVDIGEST_POST_AS`; `dist/` not built in repo |
| `agent-runner/src/manifest.ts:25-48` | exactly one `.devdigest/agents/*.yaml`, parsed with `yaml`, `AgentManifest.safeParse` |
| `agent-runner/src/skills.ts:17-19` | skill files `.devdigest/skills/<slug>.md` per manifest slug |
| `agent-runner/src/index.ts:25-33` | `DEVDIGEST_POST_AS` ∈ github_review / pr_comment / none |
| `agent-runner/src/run.ts:144-171` | artifact written before posting; exit 1 on gate or hard failure (then no artifact) |
| `agent-runner/src/artifact.ts:32-53` | artifact = counts, cost, duration_ms, agent name, version, pr_number |
| `.gitignore:3-6` | `!agent-runner/dist/` re-includes the build output → after a build it shows as untracked |
| `server/src/vendor/shared/contracts/eval-ci.ts:410-516` | `CiTarget`, `CiFile`, `AgentManifest`, `CiExportInput`, `CiInstallation`, `CiExport`, `CiRun`, `CiResultArtifact` exist; no callers of the CI ones in modules |
| `server/src/vendor/shared/contracts/knowledge.ts:350` | `ReviewStrategy` = single-pass / map-reduce / auto (same enum as `agents.strategy`) |
| `server/src/vendor/shared/adapters.ts:141-186` | `CommitFilesPayload`, `GitHubClient` with `commitFiles`, `openPullRequest`, `findOpenPr` |
| `server/src/adapters/github/octokit.ts:20,311-415` | `TIMEOUT` 30 s, `withRetry(withTimeout())` per call; `commitFiles` = one Git Data commit, branch from base if missing |
| `server/src/adapters/mocks.ts:172,279-289` | `MockGitHubClient` implements the port (only full implementer; tests use `as unknown as`) |
| `server/src/platform/container.ts:168-174` | `container.github()` throws `ConfigError` without `GITHUB_TOKEN` |
| `server/src/platform/errors.ts:7-43` | `AppError`, `NotFoundError`, `ValidationError`, `ConflictError`, `ExternalServiceError`, `ConfigError` |
| `server/src/db/schema/ci.ts:4-26` | `ci_installations` (agent FK cascade, repo text, target_type, installed_at), `ci_runs` (installation FK set null, pr_number, ran_at, status, findings_count, cost_usd, github_url, source) |
| `server/src/db/schema/runs.ts:19-44` | `agent_runs.source` enum local/ci default local; `pr_id` nullable; `duration_ms`, `cost_usd`, `findings_count` |
| `server/src/db/schema/repos.ts:5-28` | repos: owner, name, full_name, default_branch; unique (workspace, full_name); no GitHub id |
| `server/src/db/schema/agents.ts:8-35` | agents: provider enum, model, system_prompt, strategy, ci_fail_on, version |
| `server/src/modules/agents/repository.ts:99,146-185,330-332` | `getById`, `update` (ci_fail_on is a config change → version bump), `effectiveSkills` |
| `server/src/modules/agents/repository.ts:383-465` | `runAggregates`, `findingAggregates` (joins reviews), `recentRuns` — no `source` filter |
| `server/src/modules/skills/repository.ts:285-324` | `runUsage` joins `agent_runs` status done (no source filter); `findingUsage` joins `run_skills` + reviews |
| `server/src/modules/pulls/repository.ts:114-121` | `listRunCosts` by `pr_id` |
| `server/src/modules/reviews/repository/run.repo.ts:41-50` | `listRunsForPull` by `pr_id` |
| `server/src/modules/pulls/repository.ts:105-110` | PR list latest review comes from `reviews`, not `agent_runs` |
| `server/src/modules/brief/compose.ts`, `brief/routes.ts` | module pattern: `createXService(container, log)`, `withTypeProvider<ZodTypeProvider>()`, `getContext`, `IdParams` |
| `server/src/modules/index.ts` | static module registry (append `ci`) |
| `server/src/platform/resilience.ts` | `withTimeout` (races, does not cancel), `withRetry`, `isTransient` |
| `server/package.json:34,38` | `fflate`, `octokit` present; no `yaml` dependency |
| `server/README.md:60,224` | "API map" section; `GITHUB_TOKEN` "PAT with repo scope" |
| `client/src/app/agents/[id]/_components/AgentEditor/constants.ts:11-17`, `AgentEditor.tsx:34-38` | tab list + `TabBody` switch |
| `client/messages/en/agents.json:57,81-83` | `editor.tabs.ci` exists; `config.ciFailOnOptions.*` labels |
| `client/messages/en/ci.json` | existing `runs.*`, `exportWizard.*`, `ciTab.*` keys (reuse where wording matches) |
| `client/src/vendor/ui/nav.ts:21-38` | sections WORKSPACE, SKILLS LAB; no GLOBAL yet (A adds one) |
| `client/src/vendor/ui/icons.tsx:79` | `Workflow` icon exists |
| `client/src/vendor/ui/ExportWizardSteps.tsx:6` | `ExportWizardSteps({step, labels})`, no `aria-current` |
| `client/src/vendor/ui/kit/Modal.tsx:4-17` | `Modal` (title, subtitle, onClose, footer, `role="dialog"`), no Esc/focus handling |
| `client/src/lib/api.ts:12-62` | `apiFetch` JSON only (no blob) |
| `client/src/lib/hooks/agents.ts:71-79`, `core.ts:67` | `useUpdateAgent` (PUT `/agents/:id`), `useRepos` |
| `client/src/i18n/request.ts:16-25` | every `messages/en/*.json` is a namespace (ci.json already loaded) |
| `.claude/skills/pr-self-review/routing.json` | skill routing used for each task's Skills line |
| `.claude/skills/onion-architecture/SKILL.md` (preloaded) | rings, routes → services only, ORM only in repositories, fs/SDK only in infra/edge |
| `.claude/skills/frontend-architecture/SKILL.md` (preloaded) | colocate then promote; strings in messages; `import type` contracts; one-line `index.ts` |
| `.claude/skills/security/SKILL.md` (A09 §148-154) | never log tokens/keys; redact before logging |
| `.claude/skills/drizzle-orm-patterns/SKILL.md` | transactions via `db.transaction`; FK refs as arrow functions |
| `.claude/skills/postgresql-table-design/SKILL.md` | FK columns need explicit indexes; BIGINT for large ids; TIMESTAMPTZ |
| `.claude/skills/zod/SKILL.md` | `safeParse` for untrusted input; infer types from schemas |
| `.claude/skills/fastify-best-practices/SKILL.md` | rules index (`rules/routes.md`, `rules/schemas.md`, `rules/error-handling.md`) |
| `.claude/skills/react-best-practices/SKILL.md` | logic in hooks/helpers; ≤ 200 lines per component; split by concern |
| `.claude/skills/next-best-practices/SKILL.md` | thin `page.tsx`; `'use client'` on the smallest module |
| `.claude/skills/typescript-expert/SKILL.md` | strict typing, no `any` across boundaries |
| `.claude/skills/ux-states-a11y/SKILL.md` (preloaded) | loading / empty / error / in-progress states; `role="alert"`; keyboard + focus |
| researcher (external, 2026-12-16) | latest v4 SHAs: checkout v4.4.0 `11d5960a326750d5838078e36cf38b85af677262`, setup-node v4.4.0 `49933ea5288caeca8642d1e84afbd3f7d6820020`, upload-artifact v4.6.2 `ea165f8d65b6e75b540449e92b4886f43607fa02`; ncc → ESM `dist/index.js`; Node ≥ 22.7 detects ESM syntax in `.js`; ubuntu-24.04 runner ships Node 22 |

## 4. Affected modules & contracts
- **Shared schemas** (`server/src/vendor/shared/contracts/eval-ci.ts`, append; existing `CiExportInput`/`CiExport`/
  `CiRun`/`CiInstallation` stay untouched and unused):
  ```ts
  export const CiPostAs = z.enum(['github_review', 'pr_comment', 'none']);
  export const CiOptions = z.object({
    repo_id: z.string().uuid(),
    post_as: CiPostAs.default('github_review'),
    include_reopened: z.boolean().default(false),
  });
  export const CiInstallInput = CiOptions.extend({ workflow: z.string().min(1).max(65_536) });
  export const CiPreview = z.object({
    files: z.array(CiFile),                 // runner file: contents '' and editable false (not shipped to the browser)
    provider_ok: z.boolean(),               // AC-7
    runner_ok: z.boolean(),                 // AC-25
  });
  export const CiInstallResult = z.object({ pr_url: z.string(), installation_id: z.string() });
  export const CiZip = z.object({ filename: z.literal('devdigest-ci.zip'), base64: z.string() });
  export const CiVerdict = z.enum(['no_findings', 'passed', 'blocked', 'no_result']);
  export const CiInstallationRow = z.object({
    id: z.string(), repo: z.string(), repo_id: z.string().nullable(), target_type: CiTarget,
    workflow_version: z.number().int().nullable(), installed_at: z.string(), latest_verdict: CiVerdict.nullable(),
  });
  export const CiRunRow = z.object({
    id: z.string(), ran_at: z.string().nullable(), repo: z.string().nullable(), pr_number: z.number().int().nullable(),
    pr_title: z.string().nullable(), agent_id: z.string().nullable(), agent_name: z.string().nullable(),
    verdict: CiVerdict, critical: z.number().int().nullable(), warning: z.number().int().nullable(),
    suggestion: z.number().int().nullable(), cost_usd: z.number().nullable(), duration_ms: z.number().int().nullable(),
    job_url: z.string().nullable(), head_sha: z.string().nullable(),
  });
  export const CiRunsQuery = z.object({ agent_id: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(100) });
  export const CiRefreshResult = z.object({
    ingested: z.number().int(), skipped: z.number().int(),
    unreachable: z.array(z.string()),       // "owner/name" per failed installation (AC-33)
  });
  ```
  (Names checked: none of these exist in `vendor/shared/contracts/` today.)
- **Adapter port** (`server/src/vendor/shared/adapters.ts`, append to `GitHubClient`):
  ```ts
  export interface WorkflowRunMeta {
    id: number; headSha: string; repositoryId: number; prNumber: number | null;
    conclusion: string | null; htmlUrl: string; createdAt: string;
  }
  getRepositoryId(repo: RepoRef): Promise<number>;
  /** Newest-first completed `pull_request` runs of one workflow file; one page, at most `limit` (≤ 100). */
  listCompletedWorkflowRuns(repo: RepoRef, workflowFile: string, limit: number): Promise<WorkflowRunMeta[]>;
  /** Text of `fileName` inside the run's non-expired artifact `artifactName`; null when absent/expired/too big. */
  readRunArtifactFile(repo: RepoRef, runId: number, artifactName: string, fileName: string, maxBytes: number): Promise<string | null>;
  ```
- **API routes** (new `ci` module; all workspace-scoped through the agent; none accepts a CI result — AC-34):
  - `POST /agents/:id/ci/preview` body `CiOptions` → `CiPreview` (no GitHub call)
  - `POST /agents/:id/ci/install` body `CiInstallInput` → `CiInstallResult`; errors: 400 `ci_provider_not_openrouter` /
    `ci_runner_missing`, 404 agent/repo, 502 `ci_install_failed` (fixed message, no provider text)
  - `POST /agents/:id/ci/zip` body `CiInstallInput` → `CiZip` (no GitHub call, no row)
  - `GET /agents/:id/ci/installations` → `CiInstallationRow[]`
  - `GET /ci/runs?agent_id=&limit=` → `CiRunRow[]` (newest first; 100 default / max)
  - `POST /ci/refresh` → `CiRefreshResult` (pull ingest for every `gha` installation in the workspace)
  - Existing `PUT /agents/:id` is reused for `ci_fail_on` (AC-50, AC-44).
- **DB** (one migration, generated): `ci_installations` + `workflow_version integer`, `github_repo_id bigint`
  (mode number), unique `(agent_id, repo)`; `ci_runs` + `agent_run_id uuid` → `agent_runs.id` ON DELETE CASCADE
  (indexed), `pr_id uuid` → `pull_requests.id` ON DELETE SET NULL, `head_sha text`, `github_run_id bigint`,
  `critical`/`warning`/`suggestion integer`, unique `(ci_installation_id, github_run_id)`. Columns nullable (table is
  empty; no backfill). `agent_runs` gets no new columns.
- **Client**: hooks `lib/hooks/ci.ts`; keys in `lib/hooks/keys.ts`; `components/ci/CiRunsTable/`; route `app/ci/`;
  `vendor/ui/nav.ts` GLOBAL → "CI Runs"; agent editor `CiTab` + `ExportWizard`; `messages/en/ci.json`.
- **mcp-server**: unaffected (reads none of these routes).

## 5. Tasks

### T1 [shared] CI contracts + GitHub port types
- Files: `server/src/vendor/shared/contracts/eval-ci.ts` (edit, append), `server/src/vendor/shared/adapters.ts`
  (edit, append to `GitHubClient`), `client/src/vendor/shared/**` (synced by `./scripts/check-shared.sh --fix`, never
  hand-edited)
- Change: add the schemas and port members of section 4 exactly (names, field names). Keep the existing CI schemas.
- AC: enabler for AC-5–AC-7, AC-19–AC-45 (contracts used by every route and the client)
- Skills: zod, typescript-expert
- Depends on: —
- Acceptance: schemas exported from `@devdigest/shared`; `check-shared.sh` reports no drift.
- Tests by: none (L07 exception)
- Verify: `./scripts/check-shared.sh --fix && ./scripts/check-shared.sh && ./scripts/agent-check.sh server typecheck`
  (typecheck fails until T3 adds the methods — run T1+T3 back-to-back, then typecheck)

### T2 [server] Migration: CI link columns + idempotency index
- Files: `server/src/db/schema/ci.ts` (edit), `server/src/db/migrations/00NN_*.sql` + `meta/*` (new, generated)
- Change: columns / FKs / indexes of section 4. Import `agentRuns` / `pullRequests` with arrow-function references;
  `bigint('…', { mode: 'number' })` for GitHub ids. Generate with `pnpm db:generate` (non-interactive workaround from
  `server/INSIGHTS.md` 2026-12-13 if it prompts); read the SQL; apply only to the worktree DB `devdigest_ci`
  (`DATABASE_URL` of the worktree). **Planned migration** — not an unplanned one.
- AC: AC-26 (version + upsert key), AC-30 (link + counts + SHA + run id), AC-31 (unique), AC-49 (PR link lives in
  `ci_runs.pr_id`)
- Skills: drizzle-orm-patterns, postgresql-table-design, onion-architecture, typescript-expert, security
- Depends on: —
- Acceptance: generated SQL contains only `ALTER TABLE ci_installations|ci_runs …` + the two unique indexes + FK index;
  no change to other tables.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh server typecheck`
- Rebase note: after A merges, B deletes its generated migration + snapshot and regenerates on top of A's journal.

### T3 [server] GitHub adapter: repo id, workflow runs, artifact file
- Files: `server/src/adapters/github/octokit.ts` (edit), `server/src/adapters/mocks.ts` (edit)
- Change:
  - `getRepositoryId` → `octokit.rest.repos.get` → `data.id`.
  - `listCompletedWorkflowRuns` → `octokit.rest.actions.listWorkflowRuns({ workflow_id: workflowFile, status:
    'completed', event: 'pull_request', per_page: min(limit, 100) })`, ONE page (no pagination); map
    `id, head_sha, repository.id, pull_requests?.[0]?.number ?? null, conclusion, html_url, created_at`.
  - `readRunArtifactFile` → `actions.listWorkflowRunArtifacts({ run_id, name: artifactName })` → first non-`expired`
    artifact; if `size_in_bytes > maxBytes` → null; `actions.downloadArtifact({ archive_format: 'zip' })` →
    `Buffer.from(data as ArrayBuffer)` → `fflate.unzipSync` → entry `fileName` decoded UTF-8 (fatal decoder; bad UTF-8
    → null); 404/410 → null.
  - I/O policy (fixed here): every call = existing `withRetry(withTimeout(…, TIMEOUT))` (30 s per request, retry on
    transient); no pagination; the overall per-installation deadline lives in T6. Never put the redirect URL or any
    header in an error/log message.
  - `MockGitHubClient`: the three methods returning configurable fixtures (public fields like the existing mock style)
    and recording calls (so later tests can assert "no GitHub call", AC-24).
- AC: AC-28, AC-29 (repo id + run metadata), AC-32 (null on missing/expired), AC-58 (no URL/token in errors)
- Skills: onion-architecture, typescript-expert, security
- Depends on: T1
- Acceptance: port fully implemented by both classes; adapters import nothing from `modules/`.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh server arch`

### T4 [server] `ci` domain: slugs, manifest, workflow, verdict, file set, zip
- Files (all new): `server/src/modules/ci/constants.ts`, `server/src/modules/ci/domain/slug.ts`,
  `server/src/modules/ci/domain/manifest.ts`, `server/src/modules/ci/domain/workflow.ts`,
  `server/src/modules/ci/domain/verdict.ts`, `server/src/modules/ci/domain/files.ts`
- Change (pure functions, no I/O):
  - `constants.ts`: `CI_BRANCH = 'devdigest/ci'`, `WORKFLOW_FILE = 'devdigest-review.yml'`, paths
    (`.devdigest/agents/`, `.devdigest/skills/`, `.devdigest/memory.jsonl`, `.devdigest/runner/index.js`,
    `.github/workflows/devdigest-review.yml`), `ARTIFACT_NAME = 'devdigest-result'`, `RESULT_FILE =
    'devdigest-result.json'`, `PR_TITLE = 'Add DevDigest CI review'`, `MAX_ARTIFACT_BYTES = 1_000_000`,
    `RUNS_PER_INSTALLATION = 30`, `INSTALLATION_DEADLINE_MS = 60_000`, `RUNS_LIMIT = 100`, `TAB_RUNS_LIMIT = 20`, and
    the three pinned actions with SHAs from section 3 (comment `# v4.4.0` etc.).
  - `slug.ts`: `toSlug(name)` → lowercase, every run of non-`[a-z0-9]` → `-`, trimmed, fallback `agent`/`skill`;
    `uniqueSlugs(names)` → second and later duplicates get `-2`, `-3`…
  - `manifest.ts`: `buildManifest(agent, skillSlugs)` → object `{ name, provider: 'openrouter', model, system_prompt,
    skills, strategy, ci_fail_on }`, validated with `AgentManifest.parse` (AC-6), rendered as **JSON text** (JSON is
    YAML 1.2; the runner's `yaml.parse` reads it; no new dependency, no escaping risk) with one leading `# Generated by
    DevDigest` comment line.
  - `workflow.ts`: `buildWorkflow({ postAs, includeReopened })` → fixed template string: `on: pull_request: types:
    [opened, synchronize(, reopened)]` only (AC-9); `permissions: contents: read / pull-requests: write` only (AC-10);
    `concurrency` per PR; job `review` named `DevDigest Review` (the required check name, AC-46) with `if:
    github.event.pull_request.head.repo.full_name == github.repository` (AC-48), `runs-on: ubuntu-latest`,
    `timeout-minutes: 15`; steps: checkout (SHA, `persist-credentials: false`) → setup-node (SHA, `node-version: 22`)
    → commented placeholder `# - uses: devdigest/review-action@v1` with a comment that it is a placeholder until a
    published action exists (AC-62, AC-54) → `run: node .devdigest/runner/index.js` with env `OPENROUTER_API_KEY: ${{
    secrets.OPENROUTER_API_KEY }}`, `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}`, `PR_NUMBER: ${{
    github.event.pull_request.number }}`, `DEVDIGEST_POST_AS: <post_as>` (AC-11, AC-56) → upload-artifact (SHA) with
    `if: always()`, `name: devdigest-result`, `path: devdigest-result.json`, `if-no-files-found: ignore` (AC-13). Every
    non-comment `uses:` is `owner/repo@<40-hex>` (AC-12). No interpolation of any agent/user text into the YAML.
  - `verdict.ts`: `deriveCiVerdict(conclusion, artifact | null)` → `no_result` if no artifact; `no_findings` if
    conclusion `success` and `findings_count === 0`; `passed` if `success` and ≥ 1; `blocked` otherwise (artifact
    present, run failed) (AC-37). `isIngestableConclusion(c)` → only `success` / `failure` (skipped fork runs and
    cancelled runs are ignored, not counted as "skipped").
  - `files.ts`: `buildCiFiles({ manifestText, agentSlug, skills: {slug, body}[], workflow, runner })` → `CiFile[]` in
    the AC-5 order: manifest, one skill file per effective skill, `memory.jsonl` with contents `''` (AC-8), runner,
    workflow; `buildZip(files)` → `fflate.zipSync` (pure, as in `skills/domain/import.ts`).
- AC: AC-5, AC-6, AC-8, AC-9, AC-10, AC-11, AC-12, AC-54, AC-62, AC-13, AC-56, AC-37, AC-48, AC-20 (branch constant)
- Skills: onion-architecture (domain is pure), zod, typescript-expert, security
- Depends on: T1
- Acceptance: domain files import only `zod`/`fflate`/`@devdigest/shared`; the workflow text satisfies AC-9…AC-13,
  AC-48, AC-54, AC-56, AC-62 by inspection.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh server arch`

### T5 [server] `ci` module: preview, install (PR), zip + registration
- Files: `server/src/modules/ci/repository.ts` (new), `server/src/modules/ci/service.ts` (new),
  `server/src/modules/ci/compose.ts` (new), `server/src/modules/ci/routes.ts` (new),
  `server/src/modules/index.ts` (edit, append `ci`)
- Change:
  - `repository.ts` (`CiRepository(db)`): `getRepo(workspaceId, repoId)` (owner, name, fullName, defaultBranch);
    `upsertInstallation({ agentId, repo, githubRepoId, workflowVersion })` → insert … on conflict `(agent_id, repo)` do
    update `installed_at = now()`, `workflow_version`, `github_repo_id` (AC-26).
  - `service.ts` (`CiService(deps, repo)`; `CiDeps = { agents: Pick<AgentsRepository, 'getById' | 'effectiveSkills'>;
    github: () => Promise<GitHubClient>; readRunnerBundle: () => Promise<string | null>; log }` — **no secrets, no LLM**
    (AC-27)):
    - `buildFiles(ws, agentId, opts, { withRunner })` → loads agent (404), repo (404), effective skills, bundle;
      returns `{ files, providerOk: agent.provider === 'openrouter', runnerOk: bundle != null, agent, repo }`.
    - `preview` → `CiPreview` with the runner file's contents blanked (`''`, `editable: false`); manifest/skills/memory
      `editable: false`, workflow `editable: true`.
    - `install(ws, agentId, input)` → refuse 400 when `!providerOk` / `!runnerOk`; replace the workflow file contents
      with `input.workflow` verbatim (AC-55); `gh.getRepositoryId`; `gh.commitFiles({ branch: CI_BRANCH, base:
      repo.defaultBranch, message: 'Add DevDigest CI review', files })` — guard: refuse if `defaultBranch ===
      CI_BRANCH` (AC-20); `gh.findOpenPr(CI_BRANCH)` ?? `gh.openPullRequest({ title: PR_TITLE, head: CI_BRANCH, base:
      defaultBranch, body })` (AC-19, AC-21; static body naming the `OPENROUTER_API_KEY` secret); only then
      `upsertInstallation` with `workflowVersion = agent.version` (AC-26, AC-57). Any GitHub/`ConfigError` failure →
      log `{ reason: <status code or 'no_token' / 'network'> }` only, throw `ExternalServiceError` code
      `ci_install_failed` with a fixed message (AC-23, AC-58).
    - `zip(ws, agentId, input)` → same blockers and file set with the edited workflow, `buildZip`, base64; no GitHub
      call, no row (AC-24).
  - `compose.ts`: `createCiService(container: Pick<Container, 'db' | 'agentsRepo' | 'github'>, log)`;
    `readRunnerBundle` reads `fileURLToPath(new URL('../../../../agent-runner/dist/index.js', import.meta.url))` with
    `node:fs/promises` and returns null on ENOENT (edge ring wiring; keeps `fs` out of the service) (AC-25).
  - `routes.ts`: the three POST routes of section 4 with zod `params`/`body`/`response` schemas, `getContext`, one
    service call each. Body via `z.preprocess((v) => v ?? {}, …)` not needed (bodies required).
- AC: AC-5, AC-7, AC-19, AC-20, AC-21, AC-23, AC-57, AC-24, AC-25, AC-26, AC-27, AC-55, AC-58, AC-34
- Skills: onion-architecture → `references/fastify.md`, fastify-best-practices → `rules/routes.md`,
  `rules/error-handling.md`, drizzle-orm-patterns, zod, typescript-expert, security
- Depends on: T1, T2, T3, T4
- Acceptance: routes import only `compose.ts`/shared/_shared; service has no `drizzle-orm`/`node:fs`; failed install
  writes no row; responses never include a token.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh server arch`

### T6 [server] Pull ingest + CI Runs / installations reads
- Files: `server/src/modules/ci/repository.ts` (edit), `server/src/modules/ci/service.ts` (edit),
  `server/src/modules/ci/routes.ts` (edit), `server/src/modules/ci/domain/ingest.ts` (new)
- Change:
  - `domain/ingest.ts`: `validateRun({ run, artifactText, installation, agentName })` → `{ kind: 'skip' } | { kind:
    'store', artifact: CiResultArtifact | null }`: no artifact text → store with null (AC-32); otherwise
    `JSON.parse` in try + `CiResultArtifact.safeParse`; skip if parse fails, `run.repositoryId !==
    installation.githubRepoId`, `artifact.pr_number !== run.prNumber`, or `artifact.agent !== agentName` (AC-29). Head
    SHA / repo id / PR always taken from `run` (D3). `safeJobUrl(url)` → url only if it starts with
    `https://github.com/`, else null.
  - `repository.ts`: `listGhaInstallations(ws)` (join agents for workspace + agent name); `knownRunIds(installationId)`;
    `findPullId(ws, repoFullName, prNumber)` (repos ⋈ pull_requests); `insertCiRun(…)` → ONE transaction: insert
    `ci_runs` … `onConflictDoNothing` on `(ci_installation_id, github_run_id)` returning id; if nothing returned stop
    (AC-31); else insert `agent_runs` (`workspace_id`, `agent_id`, **`pr_id` NULL**, `source: 'ci'`, `status`
    `'done'` (artifact) / `'failed'` (no artifact), `provider 'openrouter'`, `model` agent model, `cost_usd`,
    `duration_ms`, `findings_count`, `ran_at` = run `createdAt`) and set `ci_runs.agent_run_id`; ci_runs fields:
    `pr_number`, `pr_id`, `head_sha`, `github_run_id`, `github_url`, `status` = verdict, counts, `cost_usd`,
    `findings_count`, `ran_at`, `source 'gha'` (AC-30). `listRuns(ws, { agentId?, limit })` → `ci_runs` ⋈
    `agent_runs` (workspace scope) ⟕ agents, ci_installations, pull_requests; `ran_at desc, id desc`; limit (AC-38,
    AC-43). `listInstallations(ws, agentId)` with resolved `repo_id` (repos by full_name) and the newest run's verdict
    (AC-42).
  - `service.ts`: `refresh(ws)` → `github()` once (missing token → every installation unreachable); for each
    installation, sequentially, `withTimeout(ingestOne(...), INSTALLATION_DEADLINE_MS)` inside try/catch: list runs →
    filter `isIngestableConclusion` and not in `knownRunIds` → per run `readRunArtifactFile(…, MAX_ARTIFACT_BYTES)` →
    `validateRun` → skip++ or `insertCiRun` (ingested++). A failing / timed-out installation → push `repo` to
    `unreachable`, log `{ installationId, reason }` (status code only), continue (AC-33). A late completion after the
    deadline is harmless (idempotent inserts). `listRuns`, `listInstallations` map to `CiRunRow` /
    `CiInstallationRow`.
  - `routes.ts`: `GET /ci/runs` (query `CiRunsQuery`), `GET /agents/:id/ci/installations`, `POST /ci/refresh`.
- AC: AC-28, AC-29, AC-30, AC-31, AC-32, AC-33, AC-38, AC-42, AC-43, AC-49 (CI rows carry no `agent_runs.pr_id`, so
  `listRunsForPull` / `listRunCosts` never see them and the PR list's latest review is `reviews`-based), AC-52, AC-58,
  AC-59 (`skipped` count), AC-27, AC-34
- Skills: onion-architecture → `references/drizzle.md`, fastify-best-practices → `rules/routes.md`,
  drizzle-orm-patterns → `references/transactions.md`, zod, typescript-expert, security
- Depends on: T5
- Acceptance: re-running refresh inserts nothing new; one unreachable installation does not stop the others; artifact
  text is never logged or rendered; no route accepts a CI result.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh server typecheck && ./scripts/agent-check.sh server arch`

### T7 [server] Exclude CI runs from agent and skill stats
- Files: `server/src/modules/agents/repository.ts` (edit: `runAggregates` add `AND r.source = 'local'`; `recentRuns`
  add `eq(t.agentRuns.source, 'local')`), `server/src/modules/skills/repository.ts` (edit: `runUsage` join condition
  add `AND r.source = 'local'`)
- Change: three one-line filters. `findingAggregates` / `findingUsage` join `reviews` / `run_skills`, which CI runs never
  have — no edit (evidence in plan-verifier report).
- AC: AC-61
- Skills: drizzle-orm-patterns, onion-architecture, typescript-expert, security
- Depends on: —
- Acceptance: existing stats tests stay green.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh server typecheck`

### T8 [docs] `server/README.md`: PAT scopes + API map rows (D12)
- Files: `server/README.md` (edit: line 224 `GITHUB_TOKEN` row → "fine-grained: Contents, Pull requests, Workflows:
  write + Actions: read (or classic `repo` + `workflow`)"; API map: the six `ci` routes)
- AC: enabler for AC-23 / AC-28 (D12)
- Skills: — (docs)
- Depends on: T6
- Acceptance: text matches the routes implemented.
- Tests by: none
- Verify: `./scripts/agent-check.sh server full` (G1 end gate) + `./scripts/check-shared.sh`

### T9 [client] CI data hooks, query keys, all `ci.json` strings
- Files: `client/src/lib/hooks/ci.ts` (new), `client/src/lib/hooks/keys.ts` (edit: `ciRuns(agentId?)`,
  `ciInstallations(agentId)`), `client/messages/en/ci.json` (edit)
- Change:
  - Hooks over `api.*` (not added to the `lib/hooks/index.ts` barrel): `useCiRuns({ agentId?, limit })`,
    `useCiInstallations(agentId)`, `useCiPreview()` / `useCiInstall()` / `useCiZip()` (mutations; install invalidates
    installations), `useCiRefresh()` (mutation; on success invalidates `ciRuns` + `ciInstallations`),
    `useCiRefreshOnOpen()` (fires `useCiRefresh().mutate()` once per mount — D1; returns the mutation for the Refresh
    button and its last result), `downloadBase64Zip(filename, base64)` helper (Blob + temporary `<a download>`).
  - `ci.json`: reuse existing keys where wording matches (`runs.title`, `runs.emptyTitle`, `runs.emptyBody`,
    `runs.refresh`, `runs.refreshing`, `exportWizard.title/back/continue/install/installing/steps.*/targets.*/
    recommended/postAs.*/postResultsLabel/installCardTitle/editable/repoLabel`); ADD (exact English from the spec):
    `exportWizard.soon` "soon"; `exportWizard.providerBlocked` (AC-7 text); `exportWizard.runnerMissing` (AC-25 text);
    `exportWizard.repoPlaceholderPick` "Select a repository"; `exportWizard.runnerNotShown` "Bundled runner (generated
    at install, not shown)"; `exportWizard.failOnLabel` "Fail CI on"; `exportWizard.triggers.opened|synchronize|
    reopened` (`pull_request:opened` …); `exportWizard.secretsTitle` "Secrets expected"; `exportWizard.secretOpenRouter`
    "Add it in Settings → Secrets and variables → Actions"; `exportWizard.secretGithubToken` "Auto-provided by
    Actions"; `exportWizard.branchProtectionNote` (AC-18 note); `exportWizard.zipCardTitle` "Download zip";
    `exportWizard.prOpened` "Pull request opened"; `exportWizard.viewPr` "View pull request";
    `exportWizard.installError` "GitHub rejected the install. The DevDigest token needs Contents: write, Pull requests:
    write and Workflows: write."; `exportWizard.retry` "Retry"; `exportWizard.close` "Close";
    `runs.subtitle` keep; `runs.skipped` "{count} runs skipped (failed validation)."; `runs.unreachable` "Couldn't
    reach GitHub for {repo}. Showing stored runs."; `runs.emptyCta` "Set up CI for an agent"; `runs.loadError` +
    `runs.retry`; `runs.table.time|repo|pr|agent|verdict|findings|cost|duration|job`; `runs.verdict.no_findings` "No
    findings", `passed` "Passed", `blocked` "Blocked", `no_result` "Failed (no result)"; `runs.durationSeconds` "{n}
    s"; `runs.jobLink` "Job"; `runs.costUnknown` "—"; `ciTab.notExportedTitle` "Not exported to CI";
    `ciTab.notExportedBody` "Run this agent automatically on pull requests in CI."; `ciTab.addToCi` "Add to CI";
    `ciTab.updateCiConfig` "Update CI config"; `ciTab.installationsTitle`, `ciTab.targetGha` "GitHub Actions",
    `ciTab.workflowVersion` "v{n}", `ciTab.installedAt`, `ciTab.latestVerdict`, `ciTab.historyTitle`,
    `ciTab.failOnNote` "Takes effect in CI after Update CI config.". Leave unused legacy keys in place.
- AC: enabler for AC-2–AC-45 UI; AC-28 / AC-41 (refresh on open + Refresh), AC-24 (download)
- Skills: frontend-architecture, react-best-practices, security
- Depends on: G1 (T1 synced contracts, T5/T6 routes)
- Acceptance: components never call `api`/`fetch`; types are `import type` from `@devdigest/shared`.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh client typecheck && ./scripts/agent-check.sh client arch`

### T10 [client] Shared CI runs table
- Files (new): `client/src/components/ci/CiRunsTable/{CiRunsTable.tsx,index.ts,helpers.ts,styles.ts}`
  (`index.ts`: `export { CiRunsTable } from "./CiRunsTable";`)
- Change: presentational table over `CiRunRow[]` with `showAgent` prop (CI Runs page: true; CI tab: false, AC-43).
  Columns: time (relative + absolute `title`), repository, PR (`#n` + title when `pr_title`, else `#n`), agent,
  verdict (text label from `runs.verdict.*`, colour only as extra), findings as CRITICAL / WARNING / SUGGESTION counts
  (text), cost (`formatCost` from `components/run-cost`; null → "—"), duration (`{n} s` from `duration_ms`, null → "—"),
  job link (`target="_blank" rel="noopener noreferrer"`, rendered only when `job_url` set) (AC-36, AC-37, AC-47).
  Wrapper `overflow-x: auto` so the job link stays reachable at 320 px. Pure helpers (`verdictKey`, `formatDuration`)
  in `helpers.ts`.
- AC: AC-36, AC-37, AC-47, AC-43 (column subset)
- Skills: frontend-architecture, react-best-practices, security
- Depends on: T9
- Acceptance: no hard-coded strings; ≤ 200 lines.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh client typecheck && ./scripts/agent-check.sh client lint`

### T11 [client] CI Runs page + nav item
- Files: `client/src/app/ci/page.tsx` (new, thin), `client/src/app/ci/_components/CiRunsView/{CiRunsView.tsx,index.ts,
  styles.ts}` (new; `index.ts`: `export { CiRunsView } from "./CiRunsView";`), `client/src/vendor/ui/nav.ts` (edit)
- Change:
  - `CiRunsView`: header (title, subtitle, Refresh button — disabled + "Refreshing…" while pending, AC-41);
    `useCiRefreshOnOpen()` (AC-28); after a refresh: `role="status"` always-mounted region with "{count} runs skipped
    (failed validation)." when `skipped > 0` (AC-59) and a warning per `unreachable` repo (AC-33); `useCiRuns({ limit:
    100 })`: loading → table `Skeleton` (AC-40); error → `ErrorState` with Retry (AC-60); empty → `EmptyState` "No CI
    runs yet" + body + cta "Set up CI for an agent" → `/agents` (AC-39); else `CiRunsTable showAgent` (AC-36, AC-38).
    Stored rows stay visible when refresh fails (AC-33).
  - `nav.ts`: append a `GLOBAL` group (after SKILLS LAB) with `{ key: "ci-runs", label: "CI Runs", icon: "Workflow",
    href: "/ci" }` (AC-35). **Expected rebase conflict**: A adds GLOBAL with "Multi-Agent Review"; on rebase keep one
    GLOBAL group with "CI Runs" as its LAST item.
- AC: AC-28, AC-33, AC-35, AC-38, AC-39, AC-40, AC-41, AC-59, AC-60
- Skills: frontend-architecture → `references/nextjs-architecture.md`, react-best-practices, next-best-practices,
  security
- Depends on: T10
- Acceptance: page.tsx only renders `CiRunsView`; one `h1`.
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh client full` (G2 end gate)

### T12 [client] Agent editor CI tab
- Files: `client/src/app/agents/[id]/_components/AgentEditor/constants.ts` (edit: append `{ key: "ci", labelKey:
  "editor.tabs.ci", icon: "Workflow" }` after stats; update the comment), `…/AgentEditor/AgentEditor.tsx` (edit:
  `if (tab === "ci") return <CiTab key={agent.id} agent={agent} />;`), new
  `…/AgentEditor/_components/CiTab/{CiTab.tsx,index.ts,constants.ts,styles.ts}` (`index.ts`: `export { CiTab } from
  "./CiTab";`; `constants.ts`: `CI_FAIL_ON_VALUES` local list — ConfigTab's constant is that folder's internal)
- Change: `useCiRefreshOnOpen()` (AC-28); `useCiInstallations(agent.id)`: none → `EmptyState` "Not exported to CI" /
  body / cta "Add to CI" (AC-51); else rows with repository, "GitHub Actions", `v{workflow_version}`, installed-at,
  latest verdict text, and "Update CI config" (opens the wizard with that row's `repo_id`, AC-45) (AC-42); an "Add to
  CI" button always in the header (AC-2) holding a ref for focus return; "Fail CI on" `Select` bound to
  `agent.ci_fail_on`, saving through `useUpdateAgent` (`{ ci_fail_on }`), with the note "Takes effect in CI after
  Update CI config." (labels `agents:config.ciFailOnOptions.*`) (AC-44); history: `useCiRuns({ agentId, limit: 20 })`
  → `CiRunsTable showAgent={false}` (AC-43) with skeleton / error states as on the page.
- AC: AC-1, AC-2, AC-28, AC-42, AC-43, AC-44, AC-45, AC-51
- Skills: frontend-architecture, react-best-practices, next-best-practices, security
- Depends on: G2
- Acceptance: `?tab=ci` selects the tab (existing `TAB_KEYS` mechanism) (AC-1).
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh client typecheck && ./scripts/agent-check.sh client lint`

### T13 [client] Export to CI wizard
- Files (new, colocated under `…/CiTab/_components/ExportWizard/`): `ExportWizard.tsx`, `index.ts` (`export {
  ExportWizard } from "./ExportWizard";`), `useExportWizard.ts`, `helpers.ts`, `styles.ts`,
  `_components/{TargetStep,PreviewStep,ConfigureStep,InstallStep}/{<Name>.tsx,index.ts}` (each `index.ts` one named
  re-export)
- Change:
  - `ExportWizard({ agent, initialRepoId?, onClose })` in `Modal` (title "Export to CI"); `ExportWizardSteps` with the
    four labels plus a visually-hidden current-step text / `aria-current="step"` wrapper (vendor component untouched);
    Esc closes and focus returns to the opener (handled in the wizard: keydown listener + `returnFocusRef` from CiTab),
    focus moves into the dialog on open (AC-2, NFR accessibility).
  - `useExportWizard` (state machine): `step`, `repoId` (preset from `initialRepoId`, AC-45), `postAs`
    (`github_review`), `includeReopened` (false), `failOn` (agent value), `workflow` + `workflowEdited`, preview result,
    install result. Rules: entering Preview calls `useCiPreview` with current options; "Continue" from Configure → (1)
    if `failOn !== agent.ci_fail_on` `useUpdateAgent` `{ ci_fail_on }` and await (AC-50), (2) re-run preview with the
    Configure options, (3) replace `workflow` only if `!workflowEdited` (AC-55: an edited workflow is never
    overwritten); Install sends `workflow` as edited.
  - `TargetStep`: four cards — GitHub Actions selected + badge "recommended"; CircleCI / Jenkins / Generic CLI with
    `aria-disabled="true"`, focusable, badge "soon", clicks ignored (AC-3); repository `Select` from `useRepos()`
    (`full_name`), "Continue" disabled until chosen (AC-4).
  - `PreviewStep`: file list from the preview (AC-5); selecting the workflow shows a monospace editable `Textarea`
    (AC-14) — edits set `workflowEdited`; other files read-only (runner shows `runnerNotShown`); `provider_ok === false`
    → AC-7 message, `runner_ok === false` → AC-25 message; either disables "Continue"; preview loading / error states.
  - `ConfigureStep`: chips `pull_request:opened` + `pull_request:synchronize` (always on), `pull_request:reopened`
    toggle default off (AC-17); "Post results as" radio: GitHub review (default, "recommended") / PR comment / None
    (exit code only) (AC-15); "Fail CI on" never/critical/warning/any preset to the agent (AC-16); secrets list with
    the two names + instructions, no status, plus the branch-protection note (AC-18).
  - `InstallStep`: two option cards "Open a PR with these files" / "Download zip"; "Install" disabled + `loading` while
    pending (AC-22); PR success → "Pull request opened" + link `target="_blank" rel="noopener noreferrer"` (AC-53);
    error → `role="alert"` with the permissions text and "Retry" (AC-23); zip → `useCiZip` + `downloadBase64Zip`
    (`devdigest-ci.zip`) (AC-24).
- AC: AC-2, AC-3, AC-4, AC-5, AC-7, AC-14, AC-55, AC-15, AC-16, AC-50, AC-17, AC-18, AC-53, AC-22, AC-23, AC-24, AC-25,
  AC-45
- Skills: frontend-architecture, react-best-practices, next-best-practices, security, ux-states-a11y
- Depends on: T12
- Acceptance: every component ≤ 200 lines; all strings from `ci` / `agents` namespaces; no secret value is read or
  displayed (AC-27, AC-58).
- Tests by: none (L07 exception)
- Verify: `./scripts/agent-check.sh client full` (G3 end gate) + `./scripts/check-shared.sh`

## 6. Order & dependencies
G1: (T1 → T3) ‖ T2 ‖ T7 → T4 → T5 → T6 → T8 · G2 (after G1): T9 → T10 → T11 · G3 (after G2): T12 → T13
→ architecture-reviewer → fix rounds (≤ 2) → plan-verifier.

## 7. Test plan
- **L07: no tests are written in this run.** The AC → test mapping in 1a is the backlog for a later `test-writer`
  run (server unit `ci-domain.test.ts` / `ci-ingest.test.ts` over pure domain; `ci.it.test.ts` with `MockGitHubClient`;
  client RTL tests colocated with each component).
- Gates per group: G1 `./scripts/agent-check.sh server full` + `./scripts/check-shared.sh`; G2 / G3
  `./scripts/agent-check.sh client full`. Existing tests must stay green (T7 touches stats queries; T3 touches the
  GitHub mock).
- Integration tests (`*.it.test.ts`, Docker): none added; the existing ones run in `server full` only if that mode
  includes them — no extra runs required.
- Runner bundle for the manual check (not committed): `cd agent-runner && pnpm install && pnpm build` (needs
  `reviewer-core` deps installed, `agent-runner/insights/INSIGHTS.md`), then `pnpm typecheck && pnpm test`. Do NOT
  stage `agent-runner/dist/` (`.gitignore:3-6` re-includes it).
- Manual demo (AC-46, AC-52; user, after implementation): worktree stack on 3011/3010 → import `devdigest-ci-demo` →
  agent CI tab → wizard → PR on `devdigest/ci` (check permissions, triggers, SHAs, no secret in files) → add
  `OPENROUTER_API_KEY` secret → merge → ruleset requiring "DevDigest Review" → same-repo test PR with a CRITICAL issue →
  check red + merge blocked → CI Runs Refresh shows the run with repo, PR, head SHA, working job link.
- e2e: none.

## 8. Risks, assumptions, open questions
- **Decisions taken by recommendation** (user asked not to be asked):
  1. AC-49 by construction: CI `agent_runs` rows keep `pr_id` NULL; the DevDigest PR link is `ci_runs.pr_id`. PR run
     list, PR cost and PR-list latest review need **zero edits** in A-owned `reviews/` / `pulls/` files (no rebase
     conflict there). Fallback if the user / reviewer prefers an explicit filter: add `eq(t.agentRuns.source,
     'local')` in `run.repo.ts:49` and `pulls/repository.ts:121` (2 lines, then an expected conflict point).
  2. Manifest written as JSON text in `.yaml` (valid YAML 1.2) — no `yaml` dependency in server.
  3. Zip built on the server (fflate, already a dependency) and returned base64 in JSON — no blob path in `apiFetch`,
     no client dependency; preview never ships the multi-MB runner to the browser.
  4. Repository GitHub id stored at install (`ci_installations.github_repo_id`), compared with `run.repository.id` at
     ingest (AC-29) — no extra call per refresh.
  5. Verdict stored in `ci_runs.status` at ingest via pure `deriveCiVerdict`; CI `agent_runs.status` = `done` /
     `failed`.
  6. One refresh route for the whole workspace, used by both the page and the CI tab.
  7. Runs with conclusion other than success/failure (skipped fork runs, cancelled) are ignored, not "skipped".
  8. Duration = artifact `duration_ms` (LLM review time); no-artifact runs show "—".
  9. Actions pinned to the latest **v4** SHAs (checkout v4.4.0, setup-node v4.4.0, upload-artifact v4.6.2); newer
     majors (v5–v7) exist but v4 is the line the course and upstream reference used.
  10. Runner bundle is not committed; the server reads `agent-runner/dist/index.js` at request time; missing → AC-25.
  11. "Fail CI on" constant duplicated in `CiTab/constants.ts` (4 values) instead of promoting ConfigTab's internal.
- Risks:
  - Bundled runner is ESM in a `.js` file with no `package.json` in `.devdigest/runner/` (AC-5 forbids extra files):
    relies on Node ≥ 22.7 module-syntax detection; the workflow pins `node-version: 22`. Verify in the demo; if it
    fails, the fix is a runner/bundle-format decision (spec D3 says runner unchanged) → back to the user.
  - `downloadArtifact` response type in Node (ArrayBuffer after the 302) is unverified (researcher); confirmed only by
    the AC-52 demo.
  - Fine-grained permission name "Actions: read" for listing runs/artifacts unverified on a docs page; README text
    follows the spec NFR.
  - A validation-failed run is re-downloaded and re-counted on every refresh (no "skipped" record — keeps the schema
    minimal); the AC-59 notice can repeat.
  - A required check skipped on fork PRs counts as passing in GitHub — accepted by D6 / AC-48.
  - Once the user edits the workflow in Preview, later Configure choices (post_as, reopened) do not rewrite it (AC-55
    wins); acceptable, visible in the edited text.
  - Rebase on A: expected conflicts in `client/src/vendor/ui/nav.ts` (GLOBAL), `server/src/modules/index.ts`,
    `client/src/lib/hooks/keys.ts`, migrations journal (regenerate B's migration), possibly
    `agents/repository.ts` / `skills/repository.ts` (T7) if A edits stats queries for its estimates.
  - `commitFiles` swallows any `getRef` error and falls back to the base branch (`octokit.ts:344-351`); a token error
    surfaces on the next call and maps to AC-23 — acceptable.
- Open questions for the user: none blocking.
- Recommendations not yet accepted: none.

## 9. Notes for architecture & security reviewers
- New outbound-only GitHub calls (repo get, workflow runs, artifacts) behind the port; no inbound route (AC-34). API
  stays 127.0.0.1-only.
- Untrusted inputs: artifact JSON (safeParse, size cap 1 MB, fatal UTF-8 decode, numbers only, never rendered as HTML),
  GitHub run fields (job URL only if `https://github.com/`), user-edited workflow (≤ 64 KB, committed verbatim to a PR
  branch, never executed by the studio).
- Secrets: `CiDeps` has no `SecretsProvider` / LLM (AC-27); GitHub token only inside the adapter; errors logged as
  status/reason codes only — the artifact redirect URL carries a signed token and must never reach a log or response
  (AC-58); install failures → fixed-message `ExternalServiceError` (global handler echoes non-AppError messages).
- Writes to GitHub only on branch `devdigest/ci` (constant) + PR; guard against `defaultBranch === 'devdigest/ci'`
  (AC-20).
- Layering: `fs` read of the runner bundle lives in `ci/compose.ts` (edge), not the service; domain pure (`fflate`,
  `zod`, shared only); ci repository writes `agent_runs` (B owns the `source='ci'` writer per spec).
- Workflow: least privilege, no `pull_request_target`, fork gate, SHA-pinned actions, `persist-credentials: false`.

## Implementation log
<!-- filled by implementer -->
