# Run: Single-case run (SPEC-06 G) + Skill Evals (SPEC-07)
Plan: docs/plans/2026-12-15-eval-run-case-skill-evals.md · Spec: specs/eval-pipeline.md (section G), specs/2026-12-15-skill-evals.md

## Run state
- Commit policy: per group and fix round
- Base: a3c42cde03b96dd3c30b9516db434c310bf41a60
- Run start: 636b8f7b8799acea29814386b926525ef92245dc
- Phase: done
- Round: 1 (max 2)
- Round 1 start: d755b86ccdff1370a5367076a656ce69f59e5832
- Groups: G1 ✅ faddec6 · G2 ✅ 7f6e0f8 · G3 ✅ 77c305a · G4 ✅ d755b86

## Implementation log
<!-- group implementers append T<n> lines here -->
- T1 ✅ 2026-12-15 21:10 — files: server+client vendor/shared eval-ci.ts, client fixtures (test-utils.tsx, EvalsTab/CaseList/helpers tests); verify: agent-check shared · server typecheck · client typecheck → pass
- T2 ✅ 2026-12-15 21:10 — files: db/schema/eval.ts, db/schema.ts, migrations/0025_modern_pixie.sql (+meta); verify: server typecheck + evals.it boot (migration applies) → pass
- T3 ✅ 2026-12-15 21:12 — files: domain/case-check.ts (new), domain/last-results.ts; verify: evals-domain tests → pass
- T4 ✅ 2026-12-15 21:15 — files: repository/checks.repo.ts (new), cases.repo.ts, runs.repo.ts (export SnapshotCases), repository.ts, ports.ts; verify: server typecheck · arch → pass
- T5 ✅ 2026-12-15 21:18 — files: run-executor.ts (reviewCase shared by runs + executeCheck), ports.ts; verify: evals-service tests (full-run behaviour unchanged) → pass
- T6 ✅ 2026-12-15 21:20 — files: service.ts, routes.ts, helpers.ts, constants.ts, README.md; verify: agent-check server → pass
- T7 ✅ 2026-12-15 21:30 — files: test/evals-case-check.test.ts (new), test/helpers/evals-fakes.ts (FakeStore + setup extracted), evals-service/domain/it tests, package.json verify:l06; verify: agent-check server (592 passed), pnpm verify:l06 (108 passed, Docker) → pass
- T8 ✅ 2026-12-15 22:10 — files: git mv CaseList/MetricCards/CaseEditModal/CaseEditor/helpers -> client/src/components/evals/ (+ case-helpers.ts), imports in EvalsTab.tsx, cases/new/page.tsx; CaseEditor `owner` prop; verify: client test related → pass
- T9 ✅ 2026-12-15 22:20 — files: lib/hooks/evals.ts (useEvalCase, useRunEvalCase, polling cases), keys.ts, evals.test.tsx, components/evals/case-helpers(.test).ts (caseCheckLine); verify: test related → pass
- T10 ✅ 2026-12-15 22:30 — files: components/evals/{CaseCheckResult,RunCaseControl}/ (new), CaseList(.tsx,.test.tsx), messages/en/eval.json; verify: test related → pass
- T11 ✅ 2026-12-15 22:40 — files: CaseEditModal(.tsx,.test.tsx,styles.ts); verify: test related → pass
- T12 ✅ 2026-12-15 22:48 — files: CaseEditor(.tsx,.test.tsx,styles.ts), cases/new/page.tsx; verify: test related → pass
- T13 ✅ 2026-12-15 22:55 — files: TurnIntoEvalCase(.tsx,.test.tsx,styles.ts); verify: test related → pass
- G2 checkpoint ✅ — ./scripts/agent-check.sh client: typecheck, lint, 405 tests, arch → pass
- T14 ✅ 2026-12-15 21:40 — files: server+client vendor/shared eval-ci.ts, client fixtures (EvalOverview.test, RunHistoryTable.test, test-utils); verify: agent-check shared · server typecheck · client typecheck → pass
- T15 ✅ 2026-12-15 21:45 — files: db/schema/eval.ts, migrations/0026_certain_skin.sql (+meta); verify: server typecheck + evals.it boot → pass
- T16 ✅ 2026-12-15 21:55 — files: repository/{cases,runs}.repo.ts, repository/skills.repo.ts (new), repository.ts, ports.ts, constants.ts; verify: server typecheck · arch → pass
- T17 ✅ 2026-12-15 21:58 — files: domain/skill-host.ts (new); verify: evals-domain tests → pass
- T18 ✅ 2026-12-15 22:02 — files: run-executor.ts; verify: evals-service/evals-skill tests → pass
- T19 ✅ 2026-12-15 22:10 — files: service.ts, helpers.ts; verify: server typecheck → pass
- T20 ✅ 2026-12-15 22:15 — files: routes.ts, helpers.ts, server/README.md; verify: agent-check server → pass
- T21 ✅ 2026-12-15 22:18 — files: modules/skills/repository.ts; verify: evals.it "S7 edge" → pass
- T22 ✅ 2026-12-15 22:40 — files: test/evals-skill.test.ts (new), evals-domain/service/case-check/it tests, helpers/evals-fakes.ts, package.json verify:l06; verify: agent-check server (620 passed), pnpm verify:l06 (141 passed, Docker) → pass
- G3 checkpoint ✅ — agent-check shared · server (typecheck, 620 tests, arch) · verify:l06 · client typecheck/test (evals) → pass
- T23 ✅ 2026-12-15 23:20 — files: lib/hooks/{evals.ts,keys.ts,evals.test.tsx}, components/evals/RunHistoryTable (variant skill, test), messages/en/eval.json; verify: test (SkillEvalsTab RunHistoryTable evals.test) → pass
- T24 ✅ 2026-12-15 23:35 — files: SkillEvalsTab/{SkillEvalsTab.tsx,.test.tsx,index.ts,styles.ts}, SkillsView/constants.ts, SkillDetail.tsx, messages (eval, skills); DatasetWarning + trial constants promoted to components/evals/ (git mv, 2 imports + EvalsTab updated); verify: test SkillEvalsTab → 12 passed
- T25 ✅ 2026-12-15 23:42 — files: app/skills/[id]/cases/new/{page.tsx,styles.ts}, components/evals/CaseEditor (skill owner, test); verify: test CaseEditor → pass
- T26 ✅ 2026-12-15 23:50 — files: TurnIntoEvalCase(.tsx,.test.tsx,styles.ts,helpers.ts new), messages/en/eval.json; verify: test TurnIntoEvalCase → 6 passed
- T27 ✅ 2026-12-15 23:58 — files: EvalOverview(.tsx,.test.tsx), messages; verify: test EvalOverview → 5 passed
- G4 checkpoint ✅ — agent-check client (typecheck, lint, 424 tests, arch) · shared in sync → pass

## Implementation log — fix round 1
<!-- added per fix round -->

## Review round 1
arch: 0 findings (1 unverified minor: skills/repository.ts writes eval tables — TD10, deliberate).
| ID | Source | Severity | Location | New? | Finding (short) | Decision | Status |
|---|---|---|---|---|---|---|---|
| R1-1 | /code-review | major | server/src/modules/evals/service.ts:327 | pre-existing | patchCase reads `before` outside the owner lock → concurrent PATCH lost update / double bump | defer (concurrency, no AC) | follow-up |
| R1-2 | /code-review | major | server/src/modules/evals/service.ts:126 | new | createFromFinding ignores chosen owner when a case for the finding exists | defer: matches spec edge (SPEC-07 line 74, SPEC-06 AC-48); UX wording follow-up | follow-up |
| R1-3 | /code-review | minor | server/src/modules/skills/repository.ts:219 | pre-existing | agent deletion leaves orphaned eval_cases/eval_datasets | defer | follow-up |
| R1-4 | /code-review | nit | service.ts:612 | new | skillDashboard dataset_warning over all runs | won't fix: SPEC-07 AC-15 says "listed runs" | closed |
| R1-5 | /code-review | nit | service.ts:425 | new | unknown host_agent_id: 400 (run) vs 404 (case check) | fix (user) | closed (F1, afa97ff) |
| R1-6 | /code-review | nit | domain/last-results.ts:28 | pre-existing | rollup takes error from last trial only | defer | follow-up |
| R1-7 | /code-review | nit | repository/runs.repo.ts:144 | pre-existing | duplicate readableReason | defer | follow-up |

Round 2: arch skipped (no import changes); /code-review not repeated — the fix touched only the host lookup in service.ts plus tests, and no critical/major is open → stop (success).

## Follow-ups
- R1-1 patchCase race (own spec: move read+merge+bump under the owner lock)
- R1-2 "Turn into eval case" shows savedSkill text when an existing agent-owned case is returned (UX; spec says existing case wins)
- R1-3 agent deletion leaves eval_cases/eval_datasets
- R1-6 rollupLastResults error from last trial only; R1-7 duplicate readableReason

## Run summary
- Agents: 4 implementer group runs (G1–G4) + 1 fix round; architecture-reviewer ×1 (0 findings); /code-review medium ×1 (7 findings); plan-verifier ×1.
- Review rounds: 1 (max 2). Findings: 1 fixed (R1-5), 5 deferred to Follow-ups (R1-1, R1-2, R1-3, R1-6, R1-7), 1 closed as spec-conformant (R1-4), 0 disputed.
- AC coverage: 34/34 met (S6/AC-29 note, AC-49..61; S7/AC-1..20), each with implementation + test.
- Checks: shared in sync · server 621 tests + arch · verify:l06 142 (7 files, Docker) · client 424 tests + lint + arch.
- Commits: G1 faddec6 · G2 7f6e0f8 · G3 77c305a · G4 d755b86 · fix afa97ff · specs e070f8b.
- Specs SPEC-06 (rev 2) and SPEC-07 set to implemented. doc-writer skipped by the user; INSIGHTS recorded in server/ and client/.

## Implementation log — fix round 1
- F1 ✅ 2026-12-15 — R1-5: service.ts skillCaseConfig/skillCaseHost (unknown host_agent_id on a skill case -> 400 EvalInputError 'Host agent not found'; no host + no default stays 404 'Agent not found'); tests: evals-skill.test.ts (new "S7/AC-17 / R1-5", old 404 assertion moved), evals.it.test.ts:489 (404 -> 400); red before fix: "S7/AC-17 / R1-5…" expected 'Host agent not found', received 'Agent not found'; verify: agent-check server → pass, verify:l06 → pass
