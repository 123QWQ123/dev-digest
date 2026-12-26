import { z } from 'zod';
import { Severity } from './findings.js';
import { FindingRecord } from './review-api.js';
import { CategoryCount, StatsPeriodQuery } from './knowledge.js';

/**
 * A5 — Observability / Multi-agent contracts (L07).
 *
 *   - MultiAgentRun        response of GET /multi-agent-runs/latest and /multi-agent-runs/:id
 *   - AgentColumn          one agent's column in the multi-agent view
 *   - FindingGroup         findings several agents reported on the same place, with per-agent takes
 *   - AgentStats           per-agent quality aggregates (GET /agents/:id/stats)
 *   - CuratorResult        the cross-session memory curator outcome
 *
 * The single-document run trace itself stays in `contracts/trace.ts` (RunTrace).
 */

// ---------------------------------------------------------------------------
// Multi-Agent Review
// ---------------------------------------------------------------------------

/** A finding of a multi-run, attributed to the agent run that produced it. */
export const MultiRunFinding = FindingRecord.extend({
  run_id: z.string(),
  agent_id: z.string().nullable(),
  agent_name: z.string(),
  /** The memory record Learn created from this finding; null = not learned yet. */
  learned_memory_id: z.string().nullable(),
});
export type MultiRunFinding = z.infer<typeof MultiRunFinding>;

/** One agent's result column in the multi-agent review. */
export const AgentColumn = z.object({
  run_id: z.string(),
  agent_id: z.string().nullable(),
  agent_name: z.string(),
  provider: z.string().nullable(),
  model: z.string().nullable(),
  status: z.enum(['running', 'done', 'failed', 'cancelled']),
  error: z.string().nullable(),
  verdict: z.string().nullable(),
  score: z.number().int().nullable(),
  summary: z.string().nullable(),
  duration_ms: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  tokens_in: z.number().int().nullable(),
  tokens_out: z.number().int().nullable(),
  findings: z.array(MultiRunFinding),
});
export type AgentColumn = z.infer<typeof AgentColumn>;

/** One agent's stance on a finding group. */
export const GroupTake = z.object({
  run_id: z.string(),
  agent_id: z.string().nullable(),
  agent_name: z.string(),
  take: z.union([Severity, z.literal('did_not_flag'), z.literal('run_failed')]),
});
export type GroupTake = z.infer<typeof GroupTake>;

/** Findings of different agents judged to be about the same place. Computed, not stored. */
export const FindingGroup = z.object({
  file: z.string(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  title: z.string(),
  members: z.array(MultiRunFinding),
  takes: z.array(GroupTake),
});
export type FindingGroup = z.infer<typeof FindingGroup>;

/** Response of GET /multi-agent-runs/latest and GET /multi-agent-runs/:id. */
export const MultiAgentRun = z.object({
  id: z.string(),
  pr_id: z.string(),
  pr_number: z.number().int(),
  pr_title: z.string(),
  ran_at: z.string(),
  agent_count: z.number().int(),
  total_duration_ms: z.number().int().nullable(),
  total_cost_usd: z.number().nullable(),
  columns: z.array(AgentColumn),
  groups: z.array(FindingGroup),
});
export type MultiAgentRun = z.infer<typeof MultiAgentRun>;

// ---------------------------------------------------------------------------
// Per-agent Stats (GET /agents/:id/stats)
// ---------------------------------------------------------------------------

/** A single (date, value) point for a sparkline/trend. */
export const StatPoint = z.object({ label: z.string(), value: z.number() });
export type StatPoint = z.infer<typeof StatPoint>;

export const AgentStats = z.object({
  agent_id: z.string(),
  agent_name: z.string(),
  runs: z.number().int(),
  findings_total: z.number().int(),
  /** accept-rate is the headline quality signal. 0..1 over acted findings. */
  accepted: z.number().int(),
  dismissed: z.number().int(),
  pending: z.number().int(),
  accept_rate: z.number().nullable(),
  dismiss_rate: z.number().nullable(),
  avg_findings_per_run: z.number().nullable(),
  total_cost_usd: z.number().nullable(),
  avg_cost_usd: z.number().nullable(),
  avg_latency_ms: z.number().nullable(),
  findings_by_severity: z.object({
    CRITICAL: z.number().int(),
    WARNING: z.number().int(),
    SUGGESTION: z.number().int(),
  }),
  /** recent runs for a small trend chart (oldest→newest). */
  trend: z.array(StatPoint),
  period_days: z.number().int(),
  /** ISO start of the period the numbers cover. */
  period_start: z.string(),
  /** Counted runs whose cost is unknown; the cost figures leave them out. */
  runs_without_cost: z.number().int(),
  /** At most 5; `share` is 0..1 of the agent's local counted runs. */
  top_skills: z.array(
    z.object({ skill_id: z.string(), name: z.string(), runs: z.number().int(), share: z.number() }),
  ),
  /** Equal intervals counted back from now, oldest → newest. */
  severity_buckets: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      CRITICAL: z.number().int(),
      WARNING: z.number().int(),
      SUGGESTION: z.number().int(),
    }),
  ),
  /** Local findings, high → low. */
  findings_by_category: z.array(CategoryCount),
});
export type AgentStats = z.infer<typeof AgentStats>;

// ---------------------------------------------------------------------------
// Run history of one agent (GET /agents/:id/stats/runs)
// ---------------------------------------------------------------------------

export const AgentRunHistoryQuery = StatsPeriodQuery.extend({
  /** Id of the last run of the previous page. */
  cursor: z.string().uuid().optional(),
});
export type AgentRunHistoryQuery = z.infer<typeof AgentRunHistoryQuery>;

export const AgentRunHistoryItem = z.object({
  run_id: z.string(),
  ran_at: z.string(),
  source: z.enum(['local', 'ci']),
  pr_id: z.string().nullable(),
  pr_number: z.number().int().nullable(),
  tokens: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  findings: z.number().int().nullable(),
  github_url: z.string().nullable(),
});
export type AgentRunHistoryItem = z.infer<typeof AgentRunHistoryItem>;

export const AgentRunHistoryPage = z.object({
  items: z.array(AgentRunHistoryItem),
  next_cursor: z.string().nullable(),
});
export type AgentRunHistoryPage = z.infer<typeof AgentRunHistoryPage>;

// ---------------------------------------------------------------------------
// Cross-session memory curator
// ---------------------------------------------------------------------------

/** A merge the curator performed (or would perform in dry-run). */
export const CuratorMerge = z.object({
  kept_id: z.string(),
  merged_ids: z.array(z.string()),
  content: z.string(),
  similarity: z.number(),
});
export type CuratorMerge = z.infer<typeof CuratorMerge>;

export const CuratorResult = z.object({
  scanned: z.number().int(),
  merges: z.array(CuratorMerge),
  removed: z.number().int(),
  dry_run: z.boolean(),
});
export type CuratorResult = z.infer<typeof CuratorResult>;
