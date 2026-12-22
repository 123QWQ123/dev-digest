# Research — SPEC-09 Export to CI (2026-12-16)

Companion to [2026-12-16-export-to-ci.md](./2026-12-16-export-to-ci.md). Read-only research, one wave of 4
`researcher` agents plus direct reads. Facts, not decisions.

## 1. GitHub integration (server)
- Port `GitHubClient` already has `openPullRequest` (`server/src/vendor/shared/adapters.ts:178`), `commitFiles`
  (`:184`, one Git Data commit: tree on base_tree → commit → create/force-update ref, `server/src/adapters/github/octokit.ts:330-396`)
  and `findOpenPr` (`:186`). No callers in `server/src/modules` yet. File contents are inline UTF-8 strings.
- Missing: list workflow runs, list/download run artifacts, fetch the repo's numeric GitHub id. `repos` stores
  owner / name / fullName / defaultBranch only (`server/src/db/schema/repos.ts`).
- Token: one PAT `GITHUB_TOKEN` (fallback `GITHUB_PAT`) via `SecretsProvider` (`server/src/adapters/secrets/local.ts:40`).
  `server/README.md:224` says "PAT with repo scope" — not enough for workflow files or the Actions API.
- GitHub docs: pushing `.github/workflows/*` needs classic `workflow` scope / fine-grained "Workflows: write";
  `GET /repos/{o}/{r}/actions/workflows/{file}/runs` accepts the file name; artifacts via
  `GET .../runs/{id}/artifacts` + `GET .../artifacts/{id}/zip` (302, URL valid 1 min, 410 when gone), Actions: read;
  default retention 90 days; run object has `head_sha`, `repository.id`, `pull_requests` (may be empty/null),
  `html_url`, `conclusion`, `status`. Links: docs.github.com/en/rest/actions/workflow-runs,
  docs.github.com/en/rest/actions/artifacts, docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps.
- `fflate` already a server dependency (`server/package.json:34`, used in `server/src/modules/skills/domain/import.ts:1`).

## 2. Data and read paths
- `agent_runs.source` (`local|ci`) exists, only writer sets `local` (`server/src/modules/reviews/repository/run.repo.ts:136`);
  no read filters on it: agent stats (`server/src/modules/agents/repository.ts:398-464`), skill stats
  (`server/src/modules/skills/repository.ts:287-324`), PR cost (`server/src/modules/pulls/repository.ts:114-121`),
  PR run list (`run.repo.ts:41-50`), boot reaper of `running` rows (`run.repo.ts:107-110`).
- Findings live in `reviews` + `findings`; stats join through `reviews`, so CI runs without reviews drop out of
  finding aggregates but count in run / cost aggregates.
- Agents: provider enum openai|anthropic|openrouter, model text, no slug, `version` int + immutable `agent_versions`
  (`server/src/db/schema/agents.ts`).

## 3. Client
- `ExportWizardSteps({step, labels})` and `AutoTriggerStatus({on, detail})` exist in `client/src/vendor/ui/`, used only in
  the showcase (AutoTriggerStatus also hard-coded off on the PR list page). `Modal`, mono `Textarea` exist; no code editor.
- Agent tabs: `client/src/app/agents/[id]/_components/AgentEditor/constants.ts:11-17` ("CI arrives with M6"), `?tab=`;
  `editor.tabs.ci` key already in `client/messages/en/agents.json:57`. `ci_fail_on` is editable in ConfigTab.
- `client/messages/en/ci.json` already has `runs`, `exportWizard`, `ciTab`, `publishDialog`, `page`.
- `nav.ts` has WORKSPACE and SKILLS LAB only; the sidebar maps `NAV` groups.

## 4. Design (decoded from the standalone HTML; sources were extracted to a session scratchpad, not committed)
- N12 wizard, N13 CI Runs, agent CI tab, sidebar GLOBAL → CI Runs (icon Workflow). Element-by-element mapping is in the
  spec's "Design review". Not in the design: "Fail CI on", "Add to CI" (present in PDF p.25 screenshot), loading /
  error / success states, running status, workflow version.
- `docs/designs/2026-12-16-export-to-ci/` was NOT created (spec-creator may write only `specs/`); the main session
  can copy the PDF screenshots (pp.25–29) there.

## 5. Reference only: `upstream/lesson-7-lab/multiagents-finish` (no code copied)
- Routes: `POST /agents/:id/export-ci`, `GET /agents/:id/ci-installations`, `POST /ci/refresh`, `GET /ci/runs`;
  no inbound endpoint. Files incl. whole `agent-runner/dist` as `.devdigest/runner/**`; export fails if bundle missing.
- Workflow: `pull_request` whitelist, `contents: read` + `pull-requests: write`, concurrency per PR, 15 min timeout,
  fork gate, "trusted config from base" step, upload-artifact `if: always()`; actions pinned by `@v4` tag, NOT SHA
  (our spec requires SHA, AC-12).
- Ingest: manual Refresh only; first 30 runs per repo; skips running; artifact validated by schema only — head SHA,
  repo id, PR NOT checked (our AC-29 adds them); `onConflictDoNothing` on (installation, actions run id); verdict
  derived at read time; stored in `agent_runs` only (migration 0013 added CI link columns); `ci_runs` unused.
- Workflow version = first 12 hex of sha256 of the workflow file; no drift check implemented.
- Client: `/ci` page without filters; CI tab with installations, history, Fail CI on, "Update CI config"; zip built
  client-side.
