# Run: Multi-Agent Review (SPEC-08)
Plan: docs/plans/2026-12-16-multi-agent-review.md · Spec: specs/2026-12-16-multi-agent-review.md

## Run state
- Commit policy: per group and fix round (main session commits)
- Base: a511303
- Run start: a511303
- Phase: done (manual demo pending)
- L07 rules: implementer writes NO new tests; review chain architecture-reviewer → fix loop (≤2) → plan-verifier; no /code-review.

## Implementation log
<!-- group implementers append T<n> lines here -->
- T1 ✅ 2026-12-16 — files: server/src/vendor/shared/contracts/{platform,review-api,observability,knowledge}.ts (+ client vendor synced); verify: check-shared --fix, shared ✅, client typecheck ✅, server typecheck ⚠️ 2 expected errors in agents/helpers.ts:144 and agents/service.ts:80 (stats now needs avg_duration_ms; fixed by T6)

- T2 ⚠️ 2026-12-16 — runs.ts schema, migration 0027_easy_dracula.sql + meta, run.repo.ts, multi-run.repo.ts, repository.ts; typecheck/arch ✅; migration generated, not applied (agent-guard blocks migrate for implementer; applied by main session after user OK)
- T3 ✅ 2026-12-16 — multi-run.ts; typecheck/arch ✅
- T4 ✅ 2026-12-16 — service.ts, run-executor.ts (Promise.all); typecheck ✅
- T5 ✅ 2026-12-16 — routes.ts; typecheck ✅
- T6 ✅ 2026-12-16 — agents/helpers.ts, agents/service.ts; server full: typecheck ✅, 768 tests ✅, arch ✅
- T11 ✅ 2026-12-16 — files: client/src/vendor/ui/nav.ts, app/multi-agent-review/{page.tsx,_components/{styles.ts,MultiAgentLanding,ConfigureRun}}, messages/en/multiAgent.json (page, configure); verify: client full → pass
- T12 ✅ 2026-12-16 — files: app/multi-agent-review/[runId]/page.tsx, _components/{MultiRunView/{MultiRunView,helpers,styles,index},TruncatedText}, multiAgent.json (run); verify: client full → pass
- T13 ✅ 2026-12-16 — files: MultiRunView/_components/{ColumnsView(+ColumnCard,ColumnLiveLog),TabsView}, components/findings/FindingCard/{FindingCard.tsx,styles.ts} (showLearn), prReview.json (learnHint; unused runReview.* removed), multiAgent.json (columns, tabs); verify: client full → pass
- T14 ✅ 2026-12-16 — files: MultiRunView/_components/DisagreementsBlock/*, multiAgent.json (disagree); running column's run_failed take shown as "running…"; verify: client full → typecheck, lint, 423 tests, arch pass

## Review round 1
- arch: 0 critical / 0 major / 1 minor (baseline unchanged; server+client arch:check clean)
- R1-1 [minor · architecture-reviewer] server/src/modules/reviews/repository/multi-run.repo.ts:6 — duplicate `ReviewRow` type (onion-dto-at-boundary) — decision: fix together with plan-verifier misses (one fix round)
- /code-review: not run (L07 rule)

## Implementation log — fix round 1

- F1 (R1-1) ✅ 2026-12-16 — ReviewRow moved to server/src/db/rows.ts, reused by repository.ts (re-export) and multi-run.repo.ts; verify: server check → pass
- F2 (R1-2) ✅ 2026-12-16 — useStartMultiRun also invalidates prSmartDiff + prIntent (as old useRunReview); verify: client check → pass
- F3 (R1-3) ✅ 2026-12-16 — runs.ts: 3-arg pgTable forces re-indent; reverted prettier line reflows (agentId/prId/source); verify: server check → pass

## Implementation log — fix round 2

- R2-1 ✅ 2026-12-16 — multi-run.ts titlesSimilar: shared ≥ MIN_SHARED_TITLE_WORDS (2) OR overlap ≥ 0.5 (with ≥1 shared); doc comment updated; verify: server check (see report)
- R2-2 ✅ 2026-12-16 — plan AC-10 threshold wording updated

## Follow-ups

## Run summary
- T7 ✅ 2026-12-16 — files: client/src/lib/hooks/{keys,multi-agent,reviews,index}.ts, pr-brief-navigation.test.tsx (mocks); verify: client full → pass
- T8 ✅ 2026-12-16 — files: RunTraceDrawer moved to client/src/components/run-trace/ (+Esc/focus return), page.tsx import, moved tests' message imports; verify: client full → pass
- T9 ✅ 2026-12-16 — files: client/src/components/multi-agent/AgentChecklist/*, client/messages/en/multiAgent.json; verify: client full → pass
- T10 ✅ 2026-12-16 — files: PR route AgentPicker/*, PrDetailHeader (+styles), page.tsx, RunReviewDropdown deleted; verify: client full → typecheck, lint, 423 tests, arch pass
