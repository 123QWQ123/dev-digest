# Run: Agent Performance and usage stats
Plan: docs/plans/2026-12-24-agent-performance.md · Spec: specs/2026-12-24-agent-performance.md

## Run state
- Commit policy: per group and fix round (never push)
- Session model: Opus (user's choice at R0)
- Base: 534b16727aa7aee1c4a266a5c79a33c333b3a47d
- Run start: e3afa77e581a9dda063a8d6666b68233d10d0118
- Phase: review
- Round: 1 (max 2)
- Groups: G1 ✅ 05802d0 (T1–T5), 8cbc95e (T6; T6b skipped) · G2 ✅ 784ea12 (T7–T9) · G3 ✅ (next commit, T10–T12)
- Not part of this run: .claude/launch.json (untracked, never commit)

## Implementation log
<!-- group implementers append T<n> lines here -->
- T1 ✅ 2026-12-24 09:24 — files: server/src/vendor/shared/contracts/{knowledge,observability,productionize}.ts, client/src/vendor/shared (synced), server/test/contracts.test.ts, client skill StatsTab.test.tsx (fixtures); verify: agent-check shared → pass, server test test/contracts.test.ts → pass (24), client typecheck → pass
- T2 ✅ 2026-12-24 09:27 — files: server/src/modules/agents/{domain/stats.ts,constants.ts,helpers.ts}, server/test/agent-stats-domain.test.ts; verify: server test test/agent-stats-domain.test.ts → pass (18)
- T3 ✅ 2026-12-24 09:28 — files: server/src/modules/agents/repository/stats.repo.ts, server/test/agent-performance.it.test.ts; verify: server test test/agent-performance.it.test.ts → pass (1)
- T5 ✅ 2026-12-24 09:27 — files: server/src/modules/skills/{routes,service,helpers}.ts, server/test/skills.it.test.ts; verify: server test test/skills.it.test.ts → pass (10)
- T4 ✅ 2026-12-24 09:29 — files: server/src/modules/agents/{stats-service,compose,routes,service,repository}.ts, server/README.md, server/test/agent-performance.it.test.ts; verify: agent-check server → pass (typecheck, 668 unit, arch), skills.it → pass (10), agent-performance.it → pass (18). T5 was coded before T4's final verify (typecheck needs both)
- T6 ⚠️ 2026-12-24 09:30 — files: server/scripts/agent-performance-bench.ts; verify: NOT RUN. The plan's verify command (tsx through pnpm) is blocked for the implementer by the agent-guard hook; no other route was tried. Median / maximum: not measured. The script type-checks. To be run by the main session from `server/`: the Verify line of T6 in the plan
- T6b ⛔ 2026-12-24 09:30 — not decided: depends on the T6 numbers (only if the maximum is over 500 ms); no schema or migration change made
- G1 final checks 2026-12-24 09:30 — agent-check server → pass (typecheck, 668 unit, arch); agent-performance.it + skills.it → pass (28); shared → in sync; client typecheck → pass

- T6 measured by the main session with the user's permission, 2026-12-24 (own container, 10 000 runs, 50 000 findings, 6 agents):
  warm-up 69.2 ms; calls (ms) 22.7, 19.5, 18.6, 17.9, 17.4, 18.2, 18.1, 18.9, 17.9, 18.5; median 18.3 ms, maximum 22.7 ms (target 500 ms) → pass
- T6b skipped (T6 within target)
- T7 ✅ 2026-12-24 09:34 — files: client/src/lib/hooks/{keys,agents,skills,ci,reviews,index}.ts, keys.test.ts, ci.test.tsx (new), both Stats tabs (pass period "30"); verify: client test ci.test.tsx + keys.test.ts → pass (9), client typecheck → pass
- T8 ✅ 2026-12-24 09:35 — files: client/src/components/stats/{period.ts,useStatsPeriod.ts,PeriodPicker.tsx,AcceptRate.tsx,TotalCost.tsx,SyncCiButton.tsx} + 3 test files (new), {CategoryDonut,StatTile}.tsx, helpers.ts(+test), index.ts, styles.ts, messages/en/stats.json, lib/github-urls.ts (safeHttpUrl), ci/CiRunsTable/{helpers.ts,CiRunsTable.tsx}, agent StatsTab (formatLatency import; its helpers.ts + test deleted); verify: agent-check client → pass (typecheck, lint, 468 tests, arch)
- T9 ✅ 2026-12-24 09:37 — files: client/src/app/agent-performance/** (new: page, AgentPerformanceView + SummaryCards/RunLine, AgentTable/AgentRow, CostSplit/CostPanel, tests), vendor/ui/nav.ts, vendor/ui/charts/Donut.tsx (legend ellipsis + title), messages/en/agentPerformance.json, app-shell/helpers.ts(+test); verify: agent-check client → pass (typecheck, lint, tests, arch)
- G2 final checks 2026-12-24 09:37 — agent-check client → pass; shared copies in sync (not changed by G2)
- T10 ✅ 2026-12-24 09:41 — files: client agent StatsTab (+test, _components/{StatsTiles,StatsPanels,TopSkills,SeverityOverTime,RunHistory}), app/agents/[id]/page.tsx, messages/en/agents.json, formatIntervalBorder moved to components/stats/helpers.ts (+test; RunLine import); verify: client test StatsTab helpers.test → pass (127), client typecheck → pass
- T11 ✅ 2026-12-24 09:42 — files: client skill StatsTab (+test rewritten on real hooks, styles), SkillsView.tsx, messages/en/skills.json; verify: client test StatsTab SkillDetail AgentEditor → pass (38), agent-check client → pass
- T12 ✅ 2026-12-24 09:42 — files: client/README.md; verify: git diff --stat client/README.md → 15 insertions
- G3 final checks 2026-12-24 09:42 — agent-check client → pass (typecheck, lint, 514 tests, arch); shared not changed by G3

## Follow-ups

## Run summary
