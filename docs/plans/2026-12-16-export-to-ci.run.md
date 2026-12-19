# Run: Export to CI (SPEC-09)
Plan: docs/plans/2026-12-16-export-to-ci.md · Spec: specs/2026-12-16-export-to-ci.md

## Run state
- Commit policy: per group and fix round (main session commits)
- Base: a511303
- Run start: a511303
- Phase: review, round 1
- L07 rules: implementer writes NO new tests; review chain architecture-reviewer → fix loop (≤2) → plan-verifier; no /code-review.

## Implementation log
<!-- group implementers append T<n> lines here -->
- T1 ✅ 2026-12-16 — files: server/src/vendor/shared/contracts/eval-ci.ts, adapters.ts (+ client vendor synced); verify: check-shared + server typecheck → pass
- T2 ⚠️ 2026-12-16 — files: server/src/db/schema/ci.ts, migrations/0027_outstanding_korg.sql + meta; SQL generated and read (only ALTER ci_* + 2 unique + 1 index + 2 FK); NOT applied to devdigest_ci: agent-guard blocks the migrate command for the implementer, so the main session must apply it; verify: server typecheck → pass
- T3 ✅ 2026-12-16 — files: server/src/adapters/github/octokit.ts, adapters/mocks.ts; verify: typecheck + arch → pass
- T4 ✅ 2026-12-16 — files: server/src/modules/ci/{constants.ts,domain/{slug,manifest,workflow,verdict,files}.ts}; verify: typecheck + arch → pass
- T5 ✅ 2026-12-16 — files: server/src/modules/ci/{ports,repository,service,compose,routes}.ts, modules/index.ts; verify: typecheck + arch → pass
- T6 ✅ 2026-12-16 — files: server/src/modules/ci/domain/ingest.ts + refresh/reads in repository/service/routes; verify: typecheck + arch → pass
- T7 ✅ 2026-12-16 — files: agents/repository.ts (runAggregates, recentRuns), skills/repository.ts (runUsage); verify: server full → pass
- T8 ✅ 2026-12-16 — files: server/README.md; verify: agent-check server full + check-shared + client typecheck → pass

- T9 ✅ 2026-12-16 — files: client/src/lib/hooks/ci.ts, keys.ts, messages/en/ci.json; verify: client typecheck + arch → pass
- T10 ✅ 2026-12-16 — files: client/src/components/ci/CiRunsTable/{CiRunsTable.tsx,index.ts,helpers.ts,styles.ts}; verify: client typecheck → pass
- T11 ✅ 2026-12-16 — files: client/src/app/ci/page.tsx, _components/CiRunsView/{CiRunsView.tsx,index.ts,styles.ts}, vendor/ui/nav.ts; verify: client full → typecheck, lint, 424 tests, arch pass
- T12 ✅ 2026-12-16 — files: AgentEditor/{constants.ts,AgentEditor.tsx}, _components/CiTab/{CiTab.tsx,index.ts,constants.ts,styles.ts}, messages/en/ci.json (+keys); verify: client typecheck + lint → pass
- T13 ✅ 2026-12-16 — files: CiTab/_components/ExportWizard/{ExportWizard.tsx,index.ts,useExportWizard.ts,helpers.ts,constants.ts,styles.ts,_components/{TargetStep,PreviewStep,ConfigureStep,InstallStep}}; verify: client full → typecheck, lint, 424 tests, arch pass

## Review round 1
- arch: 0 critical / 0 major / 1 minor (baseline unchanged; arch:check clean server+client; shared in sync)
- R1-1 [minor · architecture-reviewer] server/src/modules/ci/domain/files.ts:1 — `fflate` imported in domain (onion-domain-is-pure; pure lib, low impact) — decision: pending, fold into fix round after plan-verifier
- plan-verifier: stopped mid-run (usage limit) — rerun

## Implementation log — fix round 1
- R1-1 ✅ 2026-12-16 — files: server/src/modules/ci/domain/files.ts, ci/zip.ts (new), ci/service.ts; verify: server check → pass
- R1-2 ✅ 2026-12-16 — files: client .../TargetStep/TargetStep.tsx, styles.ts; verify: client check → pass

## Implementation log — fix round 2 (live demo findings)
- D-1 ✅ 2026-12-16 — install error said "Could not open the pull request" also when the commit step failed; now "Could not install the CI workflow on GitHub." — files: server/src/modules/ci/service.ts; verify: server check → pass (621)
- D-2 no change — `pr_title` null for a PR not imported in DevDigest is the spec'd behaviour (spec edge case "PR not imported → `#n` without title", AC-36)
- D-3 no change — artifact `version: "1"` is the runner version (`agent-runner/src/artifact.ts` RUNNER_VERSION, informational), not the agent version

## Rebase onto feat/multi-agent-review (2026-12-16)
- migration regenerated: B's 0027_outstanding_korg → 0028_dapper_shiva (same SQL, after A's 0027_easy_dracula); journal + 0027 snapshot taken from A
- conflict nav.ts GLOBAL section → both items (Multi-Agent Review, CI Runs); keys.ts, modules/index.ts auto-merged
- verify: check-shared in sync; server full 768 passed; client check 423 passed; arch clean

## Follow-ups

## Run summary
