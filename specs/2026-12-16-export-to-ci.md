# Spec: Export to CI (L07 feature B)   |   Spec ID: SPEC-09   |   Status: approved (rev 2)
Supersedes: —
Related: L07 assignment PDF (`L07 — Multi-agent + Observability + Memory _ Notion.pdf`, pp. 14–17, 24, 29–33);
parallel feature A "Multi-Agent Review" (separate spec, separate worktree, merged first);
`agent-runner/README.md`; research companion [2026-12-16-export-to-ci.research.md](./2026-12-16-export-to-ci.research.md);
design: `DevDigest Design (standalone) (3).html` screens N12 (Export to CI Wizard), N13 (CI Runs), agent page CI tab.

## Traceability: PDF / mentor requirement → AC → owning module

Owning modules: **srv-ci** = new server `ci` module (export, install, ingest, routes); **runner** = `agent-runner/`
(existing, read-only for this feature, D3); **ui-ci-tab** = agent editor CI tab + Export wizard;
**ui-ci-runs** = CI Runs page + its nav item; **shared** = `@devdigest/shared` CI contracts (`eval-ci.ts`).

| # | Requirement (source) | AC | Owner |
|---|---|---|---|
| R1 | "Add to CI" opens a 4-step wizard Target → Preview → Configure → Install (PDF p.29) | AC-1, AC-2, AC-4 | ui-ci-tab |
| R2 | Target: GitHub Actions main; other targets only if generators exist (PDF p.29) → no generators, so only GitHub Actions is shown (was: disabled "soon" cards; changed 2026-12-18 to follow the PDF) | AC-3 | ui-ci-tab |
| R3 | Preview: manifest, skills, `memory.jsonl`, editable workflow (PDF p.29) | AC-5, AC-6, AC-8, AC-14, AC-55 | srv-ci, ui-ci-tab |
| R4 | Studio and runner validate the manifest with the same Zod schema (PDF p.24) | AC-6, AC-7 | shared, srv-ci |
| R5 | ~~`memory.jsonl` empty for now (mentor)~~ `memory.jsonl` carries the repo's memory records (PDF p.12/p.29, rev 4) | AC-8 | srv-ci |
| R6 | Configure: `pull_request` opened / synchronize / optional reopened; publish mode review / PR comment / exit code (PDF p.30) | AC-9, AC-15, AC-56, AC-17 | srv-ci, ui-ci-tab |
| R7 | Configure: `Fail CI on` (mentor; PDF p.30, p.32) | AC-16, AC-50 | ui-ci-tab |
| R8 | Install: open a PR with the files or download a zip (PDF p.30) | AC-19, AC-53, AC-21, AC-22, AC-23, AC-57, AC-24, AC-25, AC-26 | srv-ci, ui-ci-tab |
| R9 | Separate branch `devdigest/ci` + PR, never write to `main` (PDF p.30); one atomic commit (mentor) | AC-19, AC-20, AC-21 | srv-ci |
| R10 | Workflow runs the bundled runner; `devdigest/review-action@v1` only a placeholder (PDF p.30) | AC-11, AC-12, AC-54, AC-62 | srv-ci |
| R11 | `GITHUB_TOKEN` permissions `contents: read`, `pull-requests: write` only (PDF p.30) | AC-10 | srv-ci |
| R12 | `OPENROUTER_API_KEY` only in GitHub Secrets; never in manifest, artifact, log, trace; wizard never reads it (PDF p.30–31) | AC-11, AC-18, AC-27, AC-58 | srv-ci, ui-ci-tab |
| R13 | No `pull_request_target`; fork PRs get no secrets (PDF p.31) | AC-9, AC-48 | srv-ci |
| R14 | External actions pinned by full commit SHA (PDF p.31) | AC-12 | srv-ci |
| R15 | Ingest writes `agent_runs` with `source='ci'`, only through an authenticated endpoint or another verified channel (PDF p.30) → pull-based (mentor, plan) | AC-13, AC-28, AC-30, AC-31, AC-32, AC-33, AC-34, AC-49, AC-61 | srv-ci |
| R16 | Ingest checks schema, commit SHA, repository id, authenticity; artifact has no secrets (PDF p.31) | AC-29, AC-59, AC-58 | srv-ci |
| R17 | CI Runs: repository, PR, agent, verdict, findings, cost, duration, job link (PDF p.30) | AC-35, AC-36, AC-37, AC-38, AC-39, AC-40, AC-60, AC-41, AC-47 | ui-ci-runs |
| R18 | Nav item "CI Runs" (mentor; design) | AC-35 | ui-ci-runs |
| R19 | Agent CI tab: installations, workflow version, history, `Fail CI on` (PDF p.30) | AC-42, AC-51, AC-43, AC-44, AC-45 | ui-ci-tab |
| R20 | B touches only `ci/`, its routes, CI Runs, agent CI tab; not the multi-run service or PR feed (PDF p.30) | Shared files table | — |
| R21 | Demo: CRITICAL finding makes the required check red; CI Runs shows the run linked to repo, PR, SHA (PDF p.32–33) | AC-46, AC-52 | all |
| R22 | Final check: "CI Runs receives an authenticated result" (PDF p.33) | AC-29, AC-34 | srv-ci |
| R23 | Spec lists own dirs/files, shared contracts + owner, merge order, check commands (PDF p.16) | "Ownership & merge order", "Check commands" | — |
| R24 | Trace keeps manifest version, model, dependencies and commit SHA of a CI run (PDF p.24) | AC-63, AC-30 | runner, srv-ci, ui-ci-runs |

**Cut or changed vs PDF (flagged):**
- C1. PDF p.17/p.32: "B reads A's finding attribution during ingest". The CI artifact carries severity counts only,
  no finding list (verified fact F2), so B does not depend on A's attribution. The merge order A → B stays as the PDF says.
- C2. PDF p.15 lists `ci/` module and its ingest as "ready infrastructure"; in our `main` they do not exist (plan
  "Що з'ясовано в коді") — they are built by this feature.
- C3. Design "Block merge on findings" toggle (requires a GitHub App) → replaced by `Fail CI on` + a note about a
  required status check (PDF p.32). No GitHub App.
- C4. Design CI Runs filter chips (Last 7 days, agents, repos, statuses, sources) → non-goal (minimalism).
- C5. Design "Secrets expected" status badges ("not set" / "ready") → names and instructions only, no status (AC-18).

## Problem & why
A DevDigest agent tuned in the local studio only reviews PRs on the author's machine, so the team cannot rely on it
for every PR. Export to CI packs the agent's configuration into the target repository and runs the same
`reviewer-core` pipeline in GitHub Actions on each PR, with a deterministic gate that can block a merge through a
required check. Because the DevDigest API is local-only (127.0.0.1), CI cannot push results back; the studio pulls
finished runs from GitHub so the user still sees every CI review, its cost and verdict in one place.

## Goals / Non-goals
- Goal: export one agent to one GitHub repository as a reviewable PR (`devdigest/ci`), or as a zip.
- Goal: the exported workflow is self-contained, least-privilege and keeps the OpenRouter key inside GitHub Secrets.
- Goal: pull finished CI runs into DevDigest (`agent_runs.source='ci'` + `ci_runs`) and show them on a CI Runs page
  and on the agent's CI tab.
- Non-goal: **maximally simple implementation** — no new abstractions, no generic "CI target" framework, no
  background scheduler; iterations come later.
- Non-goal: generators for CircleCI, Jenkins, Generic CLI (so those targets are not shown, AC-3).
- Non-goal: any inbound HTTP endpoint for CI results (the API stays 127.0.0.1-only).
- Non-goal: a marketplace action (`devdigest/review-action`); a GitHub App; reading, writing or checking GitHub
  Secrets (names and instructions only).
- Non-goal: the runner reading `memory.jsonl` into the review prompt (the file is exported, not injected; rev 4).
- Non-goal: per-finding storage of CI results (the artifact holds counts only); finding detail stays in the GitHub
  review / comment the runner posted.
- Non-goal: CI Runs filters, search, pagination; drift detection between an installed workflow and a newly
  generated one; uninstall / remove installation.
- Non-goal: validating the user-edited workflow YAML (it is committed verbatim and reviewed by a human in the PR).
- Non-goal: a "trusted config from base commit" step in the workflow (the PR author on a same-repo PR already has
  write access; fork PRs are covered by AC-48).
- Non-goal: automated tests written by the implementer in L07 (deliberate course exception); each AC still names
  its verification method for the later test-writer / manual check.
- Non-goal: a link to "GitHub Action setup docs" (no docs page yet, D12).
- Non-goal: changing the multi-agent run service, the PR findings feed or any file owned by feature A.

## User stories
- As an agent author, I can export my agent to a repo from the agent's CI tab and review the generated PR before
  merging it.
- As a reviewer of that repo, I get the agent's review on every PR, and a CRITICAL finding fails a required check.
- As the studio user, I can see every CI review (repo, PR, agent, verdict, findings, cost, duration, job link).

## Acceptance criteria (EARS)

### Part 1 — Export wizard and install

- **AC-1** (verify: test) The agent editor shall show a tab "CI" after "Stats", selectable with `?tab=ci`.
- **AC-2** (verify: test) WHEN the user clicks "Add to CI" on the CI tab, the CI tab shall open the "Export to CI"
  modal with the stepper Target → Preview → Configure → Install, positioned on Target.
- **AC-3** (verify: test) The Target step shall show one card, GitHub Actions (badge "recommended", selected), and no
  other target: PDF p.29 allows CircleCI / Jenkins / Generic CLI only when their generators exist, and none does
  (rev 2026-12-18; was: three disabled "soon" cards).
- **AC-4** (verify: test) The Target step shall require a target repository picked from the repositories imported in
  DevDigest (D4), with "Continue" disabled until one is chosen.
- **AC-5** (verify: test) WHEN the user opens Preview, the wizard shall list exactly these files:
  `.devdigest/agents/<agent-slug>.yaml`, one `.devdigest/skills/<skill-slug>.md` per skill effective for the agent,
  `.devdigest/memory.jsonl`, `.devdigest/runner/index.js`, `.github/workflows/devdigest-review.yml`.
- **AC-6** (verify: test) The generated manifest shall pass `AgentManifest` validation and carry the agent's
  name, model, system prompt, effective skill slugs, strategy and `ci_fail_on`, with `provider: openrouter`.
- **AC-7** (verify: test) IF the agent's provider is not `openrouter`, THEN the Preview step shall show
  "CI runs use OpenRouter. Switch this agent to an OpenRouter model in Config to export it." and disable
  "Continue" (D2).
- **AC-8** (verify: test) The exported `.devdigest/memory.jsonl` shall hold one JSON object per line for each memory
  record of the target repo whose status is not `stale` or `revoked`, oldest first, with the fields `id`, `content`,
  `scope`, `kind`, `status`, `origin`, `origin_ref`, `author`, `created_at`; with no such record it is an empty file
  (0 bytes) (rev 4, 2026-12-18). `draft` records are exported: the user's "Learn" click on a finding is the human
  confirmation, and there is no separate confirm step (rev 5). Their `content` has known credential formats
  redacted (SPEC-08 AC-35).
- **AC-9** (verify: test) The `on:` block of the generated workflow shall contain only `pull_request` with types
  `opened` and `synchronize` (plus `reopened` when selected in Configure) — no `pull_request_target`, no other event.
- **AC-10** (verify: test) The generated workflow shall declare `permissions` exactly `contents: read` and
  `pull-requests: write`.
- **AC-11** (verify: test) The generated workflow shall run `node .devdigest/runner/index.js` with
  `OPENROUTER_API_KEY` taken from `secrets.OPENROUTER_API_KEY` and `GITHUB_TOKEN` from `secrets.GITHUB_TOKEN`.
- **AC-12** (verify: test) Every `uses:` line of the generated workflow shall reference a 40-hex-character commit
  SHA.
- **AC-54** (verify: test) No step of the generated workflow shall use `devdigest/review-action`.
- **AC-62** (verify: test) The generated workflow shall contain `uses: devdigest/review-action@v1` only as a
  commented YAML line with a comment explaining it is a placeholder until a published action exists (D9).
- **AC-13** (verify: test) The generated workflow shall upload `devdigest-result.json` as an artifact named
  `devdigest-result` even when the review step exits non-zero.
- **AC-14** (verify: test) WHILE the workflow file is selected in Preview, the wizard shall show its content in an
  editable monospace field.
- **AC-55** (verify: test) WHEN the user edited the workflow in Preview, Install (PR or zip) shall use the edited
  text byte for byte.
- **AC-15** (verify: test) The Configure step shall offer "Post results as": "GitHub review" (default,
  "recommended"), "PR comment", "None (exit code only)".
- **AC-56** (verify: test) The generated workflow shall pass the "Post results as" choice to the runner as
  `DEVDIGEST_POST_AS` = `github_review` | `pr_comment` | `none`.
- **AC-16** (verify: test) The Configure step shall offer "Fail CI on" with options never / critical / warning /
  any, preset to the agent's current `ci_fail_on`.
- **AC-50** (verify: test) WHEN the user continues from Configure, the wizard shall save the chosen "Fail CI on" to
  the agent's `ci_fail_on` before the files are generated (the manifest then carries it, AC-6).
- **AC-17** (verify: test) The Configure step shall show trigger chips `pull_request:opened` and
  `pull_request:synchronize` always on, and `pull_request:reopened` as a toggle that is off by default.
- **AC-18** (verify: test) The Configure step shall list the expected secrets `OPENROUTER_API_KEY` ("Add it in
  Settings → Secrets and variables → Actions") and `GITHUB_TOKEN` ("Auto-provided by Actions") without any
  set / not-set status, plus the note "To block merges, make this check required in the repo's branch protection
  or ruleset."
- **AC-19** (verify: test) WHEN the user chooses "Open a PR with these files" and clicks "Install", the server
  shall create one commit containing all AC-5 files on branch `devdigest/ci` (based on the repo's default branch)
  and open a PR titled "Add DevDigest CI review" into the default branch.
- **AC-53** (verify: test) WHEN the install succeeds, the Install step shall show "Pull request opened" with a link to
  the PR (new tab).
- **AC-20** (verify: test) The install flow shall never create a commit on, or update, the repository's default
  branch.
- **AC-21** (verify: test) IF an open PR from `devdigest/ci` already exists, THEN Install shall add the new commit
  to that branch and return the existing PR link without opening a second PR.
- **AC-22** (verify: test) WHILE an install request is in progress, the "Install" button shall be disabled and
  show a loading state.
- **AC-23** (verify: test) IF GitHub rejects the install (missing token, 401/403/404, network error), THEN the
  Install step shall show a `role="alert"` message naming the token permissions needed — Contents: write, Pull
  requests: write, Workflows: write — with a "Retry" action.
- **AC-57** (verify: test) IF the install fails, THEN the server shall record no `ci_installations` row.
- **AC-24** (verify: test) WHEN the user chooses "Download zip", the wizard shall download
  `devdigest-ci.zip` containing the AC-5 files at the same paths (workflow as edited), make no GitHub call and record
  no installation.
- **AC-25** (verify: test) IF the bundled runner (`agent-runner` build output) is missing, THEN Preview shall show
  "The CI runner bundle is missing. Build agent-runner first." and disable "Continue".
- **AC-26** (verify: test) WHEN the PR is opened or reused, the server shall record one `ci_installations` row per
  (agent, repository) with target `gha`, installed-at time and workflow version
  equal to the agent's version number at export time (shown as `v<n>`, D7); a repeated install updates that row.
- **AC-27** (verify: test) The export, install and ingest flows shall not read the OpenRouter key stored in
  DevDigest.
- **AC-58** (verify: test) No generated file, API response, server log line, `agent_runs` / `ci_runs` row or trace of
  this feature shall contain a secret value (OpenRouter key, GitHub token).

### Part 2 — Ingest, CI Runs page, agent CI tab

- **AC-28** (verify: test) WHEN the user opens the CI Runs page or an agent's CI tab, or clicks "Refresh" (D1; no
  background scheduler), the server shall read, through the
  authenticated GitHub API, the completed runs of `devdigest-review.yml` for each GitHub Actions installation and
  download each new run's `devdigest-result` artifact.
- **AC-29** (verify: test) IF an artifact fails `CiResultArtifact` validation, or the run's repository id differs
  from the installation repository's GitHub id, or the artifact `pr_number` differs from the run's PR, or the
  artifact `agent` differs from the installation agent's name, THEN ingest shall store no result for that run
  (repository id, head SHA and PR come from the workflow-run metadata of the authenticated GitHub API; the runner and
  `CiResultArtifact` stay unchanged, D3).
- **AC-59** (verify: test) IF ingest skipped runs under AC-29, THEN the CI Runs page shall show the notice
  "N runs skipped (failed validation)." after the refresh.
- **AC-30** (verify: test) WHEN a run passes AC-29, ingest shall store one `agent_runs` row with `source='ci'`
  (agent, cost, duration, findings count) and one `ci_runs` row (installation, PR number, head SHA, GitHub run id,
  run URL, status), linked to the DevDigest PR when that PR is imported.
- **AC-63** (verify: test) The runner shall write into `devdigest-result.json` the model it called, the sha256 of the
  manifest file it used and the Node.js version; ingest shall store them with the runner version (`agent_runs.model`
  takes the artifact model, else the agent's current model; older artifacts without these fields still validate), and
  the CI Runs table shall show them in a "Run config" column with the commit (PDF p.24; rev 2026-12-18).
- **AC-31** (verify: test) WHEN the same GitHub run is ingested again, ingest shall create no additional rows.
- **AC-32** (verify: test) IF a completed run has no `devdigest-result` artifact (runner hard failure or expired
  artifact), THEN ingest shall store one CI run with verdict "Failed (no result)", no findings or cost, and the job
  link (D5).
- **AC-33** (verify: test) IF GitHub is unreachable or rate-limited for one installation, THEN the CI Runs page
  shall keep the stored rows visible and show the warning "Couldn't reach GitHub for <owner/name>. Showing stored
  runs.", while other installations are still ingested.
- **AC-34** (verify: inspection) The server shall expose no route that accepts a CI result from outside; ingest is
  only the outbound pull of AC-28.
- **AC-35** (verify: test) The sidebar shall show "CI Runs" (icon Workflow) as the last item of the "GLOBAL"
  section, linking to the CI Runs page.
- **AC-36** (verify: test) The CI Runs table shall show, per run: time, repository, PR (`#n` + title when the PR is
  imported, else `#n`), agent, verdict, findings as CRITICAL / WARNING / SUGGESTION counts, cost (`$0.00`, "—" when
  unknown), duration (`n s`), and a job link.
- **AC-37** (verify: test) The CI Runs verdict shall be derived without an LLM: "No findings" (run succeeded,
  0 findings), "Passed" (run succeeded, ≥ 1 finding), "Blocked" (run failed and an artifact exists),
  "Failed (no result)" (no artifact); each label is text, not colour only.
- **AC-38** (verify: test) The CI Runs table shall list runs newest first, at most
  100 rows (D8).
- **AC-39** (verify: test) IF no CI run is stored, THEN the CI Runs page shall show the empty state "No CI runs yet"
  / "Once you export an agent to CI, every automated review shows up here." with the action "Set up CI for an agent"
  linking to the Agents page.
- **AC-40** (verify: test) WHILE the runs list loads, the CI Runs page shall show a table skeleton.
- **AC-60** (verify: test) IF loading the runs list fails, THEN the CI Runs page shall show an error state with
  "Retry".
- **AC-41** (verify: test) WHILE an ingest request is in progress, the "Refresh" button shall be disabled and read
  "Refreshing…".
- **AC-42** (verify: test) The agent CI tab shall list the agent's installations with repository, target "GitHub
  Actions", workflow version, installed-at time and the latest run's verdict.
- **AC-51** (verify: test) IF the agent has no installation, THEN the CI tab shall show "Not exported to CI" /
  "Run this agent automatically on pull requests in CI." with the "Add to CI" action.
- **AC-43** (verify: test) The agent CI tab shall show this agent's CI runs (same columns as AC-36 minus agent),
  newest first, at most 20 rows (D8).
- **AC-44** (verify: test) The agent CI tab shall show a "Fail CI on" selector bound to the agent's `ci_fail_on`
  with the note "Takes effect in CI after Update CI config."
- **AC-45** (verify: test) WHEN the user clicks "Update CI config" on an installation, the CI tab shall open the
  wizard with that repository preselected.
- **AC-46** (verify: demonstration) WHEN a test PR (same repository, not a fork) with a CRITICAL issue is opened in
  the demo repository after the `devdigest/ci` PR is merged, the secret is added and the check is required, the
  required "DevDigest Review" check shall be red and block the merge. (Manual: needs a real GitHub repo, secret and
  ruleset.)
- **AC-52** (verify: demonstration) WHEN ingest runs after the AC-46 run completed, CI Runs shall show that run with
  the demo repository, the test PR, its head SHA and a working job link.
- **AC-47** (verify: test) The job link in CI Runs shall open the GitHub Actions run URL in a new tab
  (`rel="noopener noreferrer"`).
- **AC-48** (verify: test) WHERE a PR comes from a fork, the generated workflow shall skip the review job (an `if:`
  condition: head repository = base repository, D6).
- **AC-49** (verify: test) The PR page run list, the PR cost total and the PR list's latest review shall exclude
  `source='ci'` runs (D10).
- **AC-61** (verify: test) The agent Stats tab and skill stats shall exclude `source='ci'` runs from every count,
  cost and duration (D10).
  *(Superseded for the agent Stats tab by [SPEC-10](./2026-12-24-agent-performance.md) AC-4: CI runs count there; skill
  stats still exclude them.)*

## Edge cases
- Agent has no skills → no `.devdigest/skills/` files; manifest `skills: []` (AC-5, AC-6).
- Two skills whose names slug to the same value → distinct slugs (`-2` suffix) so no file is overwritten (AC-5).
- Agent name with characters unsafe for a path → slug of `[a-z0-9-]` only (AC-5).
- Repo has an old `devdigest/ci` branch but no open PR → branch updated, new PR opened (AC-19, AC-21).
- Token lacks the `workflow` scope → GitHub rejects the commit → AC-23.
- Workflow run still in progress → not ingested until completed (AC-28).
- Runner writes the artifact but posting to GitHub fails → run fails with an artifact → shown "Blocked" though the
  gate may not have triggered; accepted limitation, visible via the job link (AC-37).
- Artifact expired (retention, default 90 days) → AC-32.
- PR not imported in DevDigest → PR shown as `#n` without title (AC-36).
- Agent deleted after export → installation is removed with it (FK cascade); stored `agent_runs` keep agent null.
- Fork PR → AC-48; secrets are not available there anyway.
- User edits the workflow to drop `permissions` → committed verbatim (non-goal); the PR is human-reviewed.
- Double click on Install / Refresh → AC-22, AC-41; re-ingest → AC-31.
- Many installations → one GitHub listing per installation per ingest; one failing installation does not stop
  the rest (AC-33).

## Module interaction
- Client agent editor CI tab + wizard → server `ci` module routes (new) → GitHub port (existing
  `commitFiles` / `openPullRequest` / `findOpenPr`; new: list workflow runs, download artifact, repo id) → GitHub.
- Server `ci` module → agents and skills (read agent config, effective skills; write `ci_fail_on` via the agents
  update contract) → DB `ci_installations`, `ci_runs`, `agent_runs` (+ migration for the CI link columns).
- Server `ci` module → `agent-runner` build output (read-only file) for `.devdigest/runner/index.js`.
- In GitHub Actions: workflow → bundled runner → `reviewer-core` (grounding gate) → OpenRouter → posts review →
  writes `devdigest-result.json` → upload-artifact.
- GitHub slow / down: install fails with AC-23; ingest degrades per installation with AC-33. No LLM call in the
  studio.

```mermaid
sequenceDiagram
  participant U as User (studio :3000)
  participant API as API :3001 ci module
  participant GH as GitHub API
  participant GHA as GitHub Actions (target repo)
  U->>API: export preview / install (agent, repo, options)
  API->>GH: one commit on devdigest/ci + open or reuse PR
  GH-->>U: PR link (human reviews, adds secret, merges)
  GHA->>GHA: pull_request → node .devdigest/runner/index.js → review posted → artifact uploaded
  U->>API: CI Runs refresh
  API->>GH: list completed runs + download devdigest-result artifact
  API->>API: validate (schema, repo id, PR, agent) → agent_runs source=ci + ci_runs
  API-->>U: CI Runs rows
```

### Ownership & merge order (L07 parallel worktrees)
Merge order: `agent-runner` (PR #24, merged) → **A Multi-Agent Review** → **B Export to CI** (B rebases on A).

| Area | Owner | B may touch? |
|---|---|---|
| server `ci` module, its routes, CI migration, CI contracts in `eval-ci.ts` | B | yes (owns) |
| client CI Runs page, agent CI tab + wizard, `messages/en/ci.json` | B | yes (owns) |
| GitHub port + octokit adapter + mocks (new Actions methods) | B | yes (adds methods only) |
| `agent_runs` columns for CI link, `source='ci'` writer | B | yes |
| `agentIds[]` run request, `agent_id` attribution on findings, `multi_agent_runs` API, multi-run service, PR page / PR findings feed, "Multi-Agent Review" nav item | A | **no** |
| `client/src/vendor/ui/nav.ts` (GLOBAL section) | shared: A adds "Multi-Agent Review", B appends "CI Runs"; conflict expected on rebase | append only |
| agent editor tab list + `messages/en/agents.json` (tab label) | B | yes (one entry) |
| `server/src/modules/index.ts`, `platform/container.ts` (registration) | shared | append only |
| DB migrations journal | shared: B regenerates its migration after rebasing on A | regenerate |
| reviews / pulls read queries (AC-49 `source` filter) | A owns the files; B adds only the `source='local'` condition | minimal, flagged |
| `agent-runner/` | neither (read-only, D3) | no |

### Check commands
`./scripts/agent-check.sh server full` · `./scripts/agent-check.sh client full` · `./scripts/check-shared.sh` ·
`cd agent-runner && pnpm typecheck && pnpm test && pnpm build` · `git -C ../devdigest-ci diff --name-only` vs
`git -C ../devdigest-review diff --name-only` (overlap only in the shared rows above) · AC-46 demo flow by hand.

## Non-functional
- Performance / cost: no LLM call in the studio for this feature; one GitHub "list runs" call per installation per
  ingest plus one artifact download per new completed run. CI cost is the runner's single review per PR event, paid
  from the target repo's OpenRouter key.
- Security: least-privilege workflow (AC-10); secrets only in GitHub Secrets (AC-11, AC-27); no inbound endpoint
  (AC-34); fork PRs never run with secrets (AC-48); artifact and GitHub run fields are untrusted data validated before
  storage (AC-29). The DevDigest GitHub token needs Contents, Pull requests, Workflows: write and Actions: read
  (fine-grained) or `repo` + `workflow` (classic); `server/README.md` currently says only "repo scope".
- Accessibility: wizard is a `Modal` (focus moves in, Esc closes and returns focus to "Add to CI"); stepper exposes
  the current step (`aria-current="step"`); disabled target cards are reachable but announced as disabled; verdict and
  severity are text, not colour only; all strings are `messages/en/ci.json` / `agents.json` keys; table reflows at
  320 px without losing the job link.
- Observability: the CI `agent_runs` row records cost, duration and findings count; the GitHub run URL is the trace
  of record (no `run_traces` row for CI runs).

## Inputs (provenance)
- Agent config (name, model, system prompt, strategy, `ci_fail_on`) — [reused: M2 agents + versions]
- Effective skills of the agent — [reused: M2 skills]
- Runner bundle — [reused: `agent-runner` build output, PR #24]
- Workflow YAML, manifest YAML, memory file — [deterministic: generated from the above + wizard options + the repo's memory records]
- CI run list, run metadata (repository id, head SHA, PR, conclusion, URL) — [deterministic: GitHub Actions API]
- `devdigest-result.json` — [deterministic in studio; produced in CI by 1 LLM call per PR event paid by the target
  repo's key]

## Untrusted inputs
- `devdigest-result.json` content (written by code running in someone else's CI) → `CiResultArtifact` safeParse,
  never rendered as HTML, numeric fields only used as numbers (AC-29).
- GitHub run fields (branch names, PR titles, URLs) → displayed as text; the job link is used only if it is an
  `https://github.com/` URL.
- User-edited workflow YAML → committed verbatim to a PR branch for human review; never executed by the studio.
- In CI (runner, existing): PR diff, title, body → `wrapUntrusted` delimiters + grounding gate (`agent-runner/README.md`).

## Design review
Source: `DevDigest Design (standalone) (3).html` decoded by a researcher (N12 wizard, N13 CI Runs, agent CI tab,
sidebar). Element mapping:
- N12 stepper, Target cards → AC-2, AC-3; "recommended" badge → AC-3; repo fixed to `acme/payments-api` in mock →
  AC-4 (D4).
- N12 Preview file tree + "editable" badge → AC-5, AC-14; mock YAML uses `devdigest/review-action@v1` and
  `OPENAI_API_KEY` → replaced by AC-11 / AC-12 (PDF wins).
- N12 Configure trigger chips → AC-17; "Secrets expected" badges → AC-18 (C5); "Post results as" → AC-15;
  "Block merge on findings" → rejected (C3), replaced by AC-16 + AC-18 note.
- N12 Install cards "Open a PR with these files" / "Copy files as a zip" → AC-19, AC-24; "Need help? See the GitHub
  Action setup docs →" → non-goal (no docs page yet; proposal P4).
- N12 states not shown (loading, error, success) → AC-22, AC-23, AC-19 (PR link), AC-25.
- N13 title/subtitle, "Refresh" → AC-28, AC-41; "auto-refresh on" badge → dropped (D1, no polling); filter chips → non-goal (C4); columns
  TIMESTAMP, PULL REQUEST, AGENT, SOURCE, DUR., FINDINGS, COST, STATUS, "Trace" → AC-36 (SOURCE dropped: GitHub
  Actions only; "Trace" replaced by job link, no CI trace); empty artboard → AC-39; loading/error not shown → AC-40.
- CI tab "CI deployment", "Active in N repos", rows, "Update CI config" → AC-42, AC-45; design lacks "Add to CI"
  (PDF screenshot p.25 has it) → AC-2; not-exported state → AC-42; "Fail CI on" absent in design → AC-44 (PDF).
- Sidebar "CI Runs" in GLOBAL, icon Workflow → AC-35.

## Verified facts
| Fact | Evidence |
|---|---|
| F1 Runner reads `.devdigest/agents/*.yaml` (exactly one) validated by `AgentManifest`, posts per `DEVDIGEST_POST_AS`, exits 1 iff the gate triggers or on hard failure (then no artifact) | `agent-runner/src/manifest.ts:26-48`, `agent-runner/src/index.ts:24-34`, `agent-runner/src/run.ts:85-171` |
| F2 `CiResultArtifact` = counts (critical/warning/suggestion), cost, duration, agent name, version, pr_number — no head SHA, no repo id, no finding list | `server/src/vendor/shared/contracts/eval-ci.ts:505-515`, `agent-runner/src/artifact.ts:32-53` |
| F3 `ci_installations`, `ci_runs` exist; `agent_runs.source` enum `local|ci`; `prId` nullable | `server/src/db/schema/ci.ts:4-26`, `server/src/db/schema/runs.ts:19-45` |
| F4 GitHub port already has one-commit `commitFiles`, `openPullRequest`, `findOpenPr`; no Actions run/artifact methods; repo GitHub id not stored | `server/src/vendor/shared/adapters.ts:178-186`, researcher report (octokit.ts:330-396, schema/repos.ts) |
| F5 No server read of `agent_runs` filters by `source` (stats, PR cost, run list) | researcher report: `server/src/modules/agents/repository.ts:398-405`, `server/src/modules/pulls/repository.ts:114-121`, `server/src/modules/reviews/repository/run.repo.ts:41-50` |
| F6 `agents.ci_fail_on` enum never/critical/warning/any already editable in Config; agent provider can be openai/anthropic/openrouter; runner uses OpenRouter only | `server/src/db/schema/agents.ts:25`, `server/src/vendor/shared/contracts/knowledge.ts:359`, `agent-runner/src/index.ts:31` |
| F7 Running DevDigest agents use `deepseek/deepseek-v4-flash` and free models, none Haiku 5.5 | MCP `list_agents` (2026-12-16) |

## Decisions log
User answers, 2026-12-16 (relayed by the main session). No open clarification remains.

| # | Category | Decision | ACs |
|---|---|---|---|
| D1 | Data & loading | Ingest runs once when the CI Runs page or an agent CI tab opens, plus the "Refresh" button; no background scheduler; the design's "auto-refresh on" badge is dropped (was Q1) | AC-28, AC-41 |
| D2 | Data & loading | Manifest uses the agent's own model; provider must be OpenRouter, otherwise export is blocked. For L07 the agents stay on `deepseek/deepseek-v4-flash` via OpenRouter, not Haiku 5.5 (was Q2) | AC-6, AC-7 |
| D3 | Edge cases | Repository id, head SHA and PR come from workflow-run metadata via the authenticated GitHub API, cross-checked against the artifact `pr_number` and `agent`. Rev 2026-12-18: "`agent-runner` and `CiResultArtifact` unchanged" dropped, because PDF p.24 needs run provenance — the artifact gains optional `model`, `manifest_sha`, `node_version` (AC-63) (was Q3) | AC-29, AC-30, AC-63 |
| D4 | Interactions | Target repository is picked from repos imported in DevDigest (was Q4) | AC-4, AC-30 |
| D5 | Edge cases | Completed run without artifact → stored as "Failed (no result)" with the job link (was L1) | AC-32, AC-37 |
| D6 | Edge cases | Fork PRs: review job skipped via `if:` head repo = base repo (was L2) | AC-48 |
| D7 | State & persistence | Workflow version = agent version at export time (was L3) | AC-26, AC-42 |
| D8 | Display & sorting | Limits: 100 rows on CI Runs, 20 on the agent CI tab (was L4) | AC-38, AC-43 |
| D9 | Display & sorting | `devdigest/review-action@v1` only as a commented YAML line with an explanation (was L5) | AC-54, AC-62 |
| D10 | Display & sorting | CI runs excluded from agent Stats, skill stats and the PR view (was L6) | AC-49, AC-61 |
| D11 | Size | All ACs kept in one spec; the plan splits into Part 1 (export + install) and Part 2 (ingest, CI Runs, CI tab) | — |
| D12 | Proposals | P2 accepted as a doc follow-up (`server/README.md` PAT scopes: Contents, Pull requests, Workflows: write + Actions: read); P3 YAML validation, P4 docs link, P6 base-commit trusted config stay non-goals | — |

## Revisions
- rev 2 (2026-12-16): user answers applied (D1–D12); all open clarification markers closed. Changed: AC-4, AC-7,
  AC-26, AC-28, AC-29, AC-32, AC-38, AC-43, AC-48, AC-49, AC-54. New: AC-61 (stats exclusion split out of AC-49),
  AC-62 (commented placeholder line). Status stays `draft` for the user / main session to set `approved`
  (spec-creator never writes `approved`).
- rev 3 (2026-12-18, PDF re-check): AC-3 shows only GitHub Actions (PDF p.29: other targets only with a generator);
  new AC-63 + R24 (CI run provenance, PDF p.24); D3 revised (runner artifact extended, backward compatible).
- rev 4 (2026-12-18, PDF re-check): AC-8 / R5 — `memory.jsonl` carries the repo's non-stale, non-revoked memory
  records (Learn, SPEC-08 AC-35); the non-goal "exported empty" replaced by "not injected by the runner".
- rev 5 (2026-12-19, pr-self-review): AC-8 — `draft` records stay in the export; the Learn click counts as the human
  confirmation (decided by the user); the content is redacted at Learn time.
- note (2026-12-24): AC-61 / D10 superseded by SPEC-10 AC-4 for the agent Stats tab only; no other change.
