/* keys.ts — the ONE place React Query keys are defined. Hooks, invalidations
   and cache updates all go through these factories, so a key can't drift
   between the query that fills the cache and the mutation that clears it. */

/** Hooks are often called before an id is known (`enabled: !!id`) — keys carry it as-is. */
type Id = string | number | null | undefined;

export const queryKeys = {
  settings: () => ["settings"] as const,
  secretsStatus: () => ["secrets-status"] as const,
  repos: () => ["repos"] as const,
  pulls: (repoId: Id) => ["pulls", repoId] as const,
  pull: (prId: Id) => ["pull", prId] as const,
  context: (repoId: Id) => ["context", repoId] as const,
  contextFile: (repoId: Id, path: Id) => ["context-file", repoId, path] as const,
  /** Prefix matching every cached document text of a repo (a resync can change them all). */
  contextFilesAll: (repoId: Id) => ["context-file", repoId] as const,
  contextSync: (repoId: Id) => ["context-sync", repoId] as const,
  contextAttachments: (repoId: Id, kind: Id, ownerId: Id) => ["context-attachments", repoId, kind, ownerId] as const,
  /** Prefix matching every owner's attachment set for a repo (effective sets cross owners). */
  contextAttachmentsAll: (repoId: Id) => ["context-attachments", repoId] as const,
  agents: () => ["agents"] as const,
  agent: (id: Id) => ["agent", id] as const,
  /** Prefix matching every agent detail (Promote only knows the run id). */
  agentAll: () => ["agent"] as const,
  agentSkills: (agentId: Id) => ["agent-skills", agentId] as const,
  /** Prefix matching every agent's link set (a skill edit changes all of them). */
  agentSkillsAll: () => ["agent-skills"] as const,
  skills: () => ["skills"] as const,
  skill: (id: Id) => ["skill", id] as const,
  skillVersions: (id: Id) => ["skill-versions", id] as const,
  skillStats: (id: Id, period: Id) => ["skill-stats", id, period] as const,
  /** Prefix matching every skill's stats (a triaged finding moves them all). */
  skillStatsAll: () => ["skill-stats"] as const,
  agentStats: (id: Id, period: Id) => ["agent-stats", id, period] as const,
  /** Run history of one agent; under the `agent-stats` prefix so every stats invalidation covers it. */
  agentStatsRuns: (id: Id, period: Id) => ["agent-stats", id, period, "runs"] as const,
  agentStatsAll: () => ["agent-stats"] as const,
  /** Prefix matching one agent's stats and run history, every period. */
  agentStatsOf: (id: Id) => ["agent-stats", id] as const,
  agentPerf: (period: Id) => ["agent-perf", period] as const,
  /** Prefix matching the performance page of every period. */
  agentPerfAll: () => ["agent-perf"] as const,
  tokenCount: (text: string) => ["token-count", text] as const,
  providerModels: (provider: Id) => ["provider-models", provider] as const,
  /** Prefix matching every provider's model list (for invalidation). */
  providerModelsAll: () => ["provider-models"] as const,
  repoIntelState: (repoId: Id) => ["repo-intel-state", repoId] as const,
  conventions: (repoId: Id) => ["conventions", repoId] as const,
  prActiveRuns: (prId: Id) => ["pr-active-runs", prId] as const,
  prRuns: (prId: Id) => ["pr-runs", prId] as const,
  reviews: (prId: Id) => ["reviews", prId] as const,
  prIntent: (prId: Id) => ["pr-intent", prId] as const,
  prBlast: (prId: Id) => ["pr-blast", prId] as const,
  prHistory: (prId: Id) => ["pr-history", prId] as const,
  prBrief: (prId: Id) => ["pr-brief", prId] as const,
  prSmartDiff: (prId: Id) => ["pr-smart-diff", prId] as const,
  prComments: (prId: Id) => ["pr-comments", prId] as const,
  /** Prefix matching every multi-agent run read (a finding action or a new run refreshes them all). */
  multiRunAll: () => ["multi-run"] as const,
  multiRun: (id: Id) => ["multi-run", id] as const,
  multiRunLatest: (prId: Id) => ["multi-run", "latest", prId ?? null] as const,
  runTrace: (runId: Id) => ["run-trace", runId] as const,
  evalCases: (agentId: Id) => ["eval-cases", agentId] as const,
  /** Prefix matching every agent's cases (case edit/delete only know the case id). */
  evalCasesAll: () => ["eval-cases"] as const,
  /** Under the `eval-cases` prefix so every case invalidation also covers skill cases. */
  skillEvalCases: (skillId: Id) => ["eval-cases", "skill", skillId] as const,
  evalCase: (caseId: Id) => ["eval-case", caseId] as const,
  /** Prefix matching every single-case read (a settled check refreshes them all). */
  evalCaseAll: () => ["eval-case"] as const,
  evalCasePreview: (findingId: Id) => ["eval-case-preview", findingId] as const,
  evalRuns: (agentId: Id) => ["eval-runs", agentId] as const,
  evalRunsAll: () => ["eval-runs"] as const,
  evalRun: (runId: Id) => ["eval-run", runId] as const,
  evalDashboard: (agentId: Id) => ["eval-dashboard", agentId] as const,
  evalDashboardAll: () => ["eval-dashboard"] as const,
  /** Under the `eval-dashboard` prefix so run/case invalidations also cover the skill dashboard. */
  skillEvalDashboard: (skillId: Id) => ["eval-dashboard", "skill", skillId] as const,
  evalOverview: () => ["eval-overview"] as const,
  evalCompare: (a: Id, b: Id) => ["eval-compare", a, b] as const,
  evalCompareAll: () => ["eval-compare"] as const,
  /** Without an id it is the prefix matching every CI runs list (a refresh changes them all). */
  ciRuns: (agentId?: Id) => (agentId ? (["ci-runs", agentId] as const) : (["ci-runs"] as const)),
  ciInstallations: (agentId: Id) => ["ci-installations", agentId] as const,
};

/**
 * `placeholderData` for a query keyed `[name, id, period]`: while another period of the same entity
 * loads, its previous numbers stay. Another entity's numbers are never shown in their place.
 */
export function previousPeriodOf<T>(id: Id) {
  return (previous: T | undefined, previousQuery: { queryKey: readonly unknown[] } | undefined) =>
    previousQuery?.queryKey[1] === id ? previous : undefined;
}
