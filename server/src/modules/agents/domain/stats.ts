/**
 * Counting rules of the usage stats (SPEC-10): periods, intervals and the folds from grouped
 * query rows to the contracts. Pure; the row types are declared here and the repository
 * returns them.
 */
import type {
  AgentPerf,
  AgentPerfRow,
  AgentStats,
  CategoryCount,
  DeletedAgentsPerf,
  PerfCostSegment,
  StatsPeriod,
} from '@devdigest/shared';
import { daysBefore } from '../../_shared/domain/period.js';
import { RUN_LINE_PLANS, SEVERITY_BUCKET_PLANS, type BucketPlan } from '../constants.js';

// ---- row types ---------------------------------------------------------------

/** Counted runs of one (agent, run model) pair: sums and counts, never averages. */
export interface RunUsageRow {
  /** null = the agent was deleted. */
  agentId: string | null;
  agentName: string | null;
  provider: string | null;
  /** The agent's current model. */
  agentModel: string | null;
  /** The model the runs used. */
  runModel: string | null;
  runs: number;
  localRuns: number;
  knownCostRuns: number;
  costSum: number | null;
  timedRuns: number;
  durationSum: number | null;
  lastRunAt: Date;
}

/** Findings of local counted runs, per severity. */
export interface SeverityUsage {
  severity: string;
  findings: number;
  accepted: number;
  dismissed: number;
}

export interface FindingUsageRow extends SeverityUsage {
  agentId: string | null;
}

/** Findings count of one of an agent's latest runs (newest first). */
export interface RecentFindingCount {
  agentId: string;
  findings: number;
}

export interface KnownCost {
  sum: number | null;
  runs: number;
}

/** `index` = age of the interval counted back from now (0 = newest). */
export interface IntervalRuns {
  index: number;
  runs: number;
}

export interface IntervalSeverity {
  index: number;
  severity: string;
  findings: number;
}

export interface SkillRuns {
  skillId: string;
  name: string;
  runs: number;
}

export interface RecentScore {
  ranAt: Date;
  score: number | null;
}

// ---- periods and intervals -----------------------------------------------------

export function periodStart(now: Date, period: StatsPeriod): Date {
  return daysBefore(now, Number(period));
}

/** The period of the same length that ends where the current one starts. */
export function previousPeriod(now: Date, period: StatsPeriod): { from: Date; to: Date } {
  const to = periodStart(now, period);
  return { from: periodStart(to, period), to };
}

export function bucketPlan(period: StatsPeriod): BucketPlan {
  return SEVERITY_BUCKET_PLANS[period];
}

export function runLinePlan(period: StatsPeriod): BucketPlan {
  return RUN_LINE_PLANS[period];
}

/** Position of an age index in an oldest-first list; indexes outside the plan are clamped. */
function position(index: number, { count }: BucketPlan): number {
  return count - 1 - Math.min(Math.max(index, 0), count - 1);
}

/** The plan's intervals, oldest first; the oldest one never starts before the period. */
function intervals(now: Date, plan: BucketPlan, from: Date): { from: string; to: string }[] {
  return Array.from({ length: plan.count }, (_, i) => {
    const age = plan.count - 1 - i;
    const to = now.getTime() - age * plan.intervalMs;
    return {
      from: new Date(Math.max(to - plan.intervalMs, from.getTime())).toISOString(),
      to: new Date(to).toISOString(),
    };
  });
}

function emptySeverity() {
  return { CRITICAL: 0, WARNING: 0, SUGGESTION: 0 };
}

function isSeverity(value: string): value is keyof ReturnType<typeof emptySeverity> {
  return Object.hasOwn(emptySeverity(), value);
}

export function toSeverityBuckets(
  rows: IntervalSeverity[],
  now: Date,
  period: StatsPeriod,
): AgentStats['severity_buckets'] {
  const plan = bucketPlan(period);
  const out = intervals(now, plan, periodStart(now, period)).map((i) => ({ ...i, ...emptySeverity() }));
  for (const r of rows) {
    const bucket = out[position(r.index, plan)];
    if (bucket && isSeverity(r.severity)) bucket[r.severity] += r.findings;
  }
  return out;
}

export function toRunLine(
  rows: IntervalRuns[],
  now: Date,
  period: StatsPeriod,
): AgentPerf['summary']['runs_over_time'] {
  const plan = runLinePlan(period);
  const out = intervals(now, plan, periodStart(now, period)).map((i) => ({ ...i, runs: 0 }));
  for (const r of rows) {
    const point = out[position(r.index, plan)];
    if (point) point.runs += r.runs;
  }
  return out;
}

// ---- sums --------------------------------------------------------------------

export function ratio(num: number, den: number): number | null {
  return den > 0 ? num / den : null;
}

export function sumFindings(rows: SeverityUsage[]) {
  const bySeverity = emptySeverity();
  let total = 0;
  let accepted = 0;
  let dismissed = 0;
  for (const r of rows) {
    total += r.findings;
    accepted += r.accepted;
    dismissed += r.dismissed;
    if (isSeverity(r.severity)) bySeverity[r.severity] += r.findings;
  }
  return { total, accepted, dismissed, bySeverity };
}

/** Totals over usage rows. Cost is null when no run has a known cost (never 0). */
function sumRuns(rows: RunUsageRow[]) {
  let runs = 0;
  let localRuns = 0;
  let knownCostRuns = 0;
  let costSum = 0;
  let timedRuns = 0;
  let durationSum = 0;
  let lastRunMs: number | null = null;
  for (const r of rows) {
    runs += r.runs;
    localRuns += r.localRuns;
    knownCostRuns += r.knownCostRuns;
    costSum += r.costSum ?? 0; // only the sum; knownCostRuns decides whether it is shown
    timedRuns += r.timedRuns;
    durationSum += r.durationSum ?? 0;
    lastRunMs = Math.max(lastRunMs ?? r.lastRunAt.getTime(), r.lastRunAt.getTime());
  }
  return {
    runs,
    localRuns,
    runsWithoutCost: runs - knownCostRuns,
    totalCost: knownCostRuns > 0 ? costSum : null,
    avgCost: ratio(costSum, knownCostRuns),
    avgDuration: ratio(durationSum, timedRuns),
    lastRunAt: lastRunMs === null ? null : new Date(lastRunMs).toISOString(),
  };
}

function groupBy<T, K>(rows: T[], key: (row: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const row of rows) {
    const group = out.get(key(row));
    if (group) group.push(row);
    else out.set(key(row), [row]);
  }
  return out;
}

const byName = (a: string, b: string) => a.localeCompare(b, 'en');

// ---- agent performance page --------------------------------------------------

export interface PerfInput {
  now: Date;
  period: StatsPeriod;
  usage: RunUsageRow[];
  findings: FindingUsageRow[];
  recent: RecentFindingCount[];
  previousCost: KnownCost;
  runIntervals: IntervalRuns[];
}

/** AC-11: accept rate high → low, no rate last, then runs high → low, then name. */
export function compareAgentRows(a: AgentPerfRow, b: AgentPerfRow): number {
  // A rate is 0..1, so -1 puts "no rate" after every rate.
  return (
    (b.accept_rate ?? -1) - (a.accept_rate ?? -1) ||
    b.runs - a.runs ||
    byName(a.agent_name, b.agent_name)
  );
}

function toPerfRow(
  agentId: string,
  usage: RunUsageRow[],
  findings: FindingUsageRow[],
  recent: RecentFindingCount[],
): AgentPerfRow {
  const r = sumRuns(usage);
  const f = sumFindings(findings);
  const decided = f.accepted + f.dismissed;
  const config = usage[0];
  return {
    agent_id: agentId,
    agent_name: config?.agentName ?? '',
    provider: config?.provider ?? null,
    model: config?.agentModel ?? null,
    runs: r.runs,
    findings_total: f.total,
    accepted: f.accepted,
    dismissed: f.dismissed,
    accept_rate: ratio(f.accepted, decided),
    dismiss_rate: ratio(f.dismissed, decided),
    avg_findings_per_run: ratio(f.total, r.localRuns),
    total_cost_usd: r.totalCost,
    avg_cost_usd: r.avgCost,
    avg_latency_ms: r.avgDuration,
    last_run_at: r.lastRunAt,
    findings_by_severity: f.bySeverity,
    trend: recent.map((x) => x.findings).reverse(),
    runs_without_cost: r.runsWithoutCost,
  };
}

function toDeletedAgents(
  usage: RunUsageRow[],
  findings: FindingUsageRow[],
): DeletedAgentsPerf | null {
  if (usage.length === 0) return null;
  const r = sumRuns(usage);
  const f = sumFindings(findings);
  return {
    runs: r.runs,
    accepted: f.accepted,
    dismissed: f.dismissed,
    accept_rate: ratio(f.accepted, f.accepted + f.dismissed),
    total_cost_usd: r.totalCost,
    avg_cost_usd: r.avgCost,
    runs_without_cost: r.runsWithoutCost,
    avg_latency_ms: r.avgDuration,
    last_run_at: r.lastRunAt,
  };
}

/**
 * One part per key with a known cost, high → low. A part that cost 0 stays, a part with only
 * unknown cost is left out. A null key (deleted agents, unknown model) sorts after named ties.
 */
function costSplit(
  usage: RunUsageRow[],
  key: (row: RunUsageRow) => string | null,
  label: (row: RunUsageRow) => string | null,
): PerfCostSegment[] {
  const parts: PerfCostSegment[] = [];
  for (const [k, rows] of groupBy(usage, key)) {
    const value = sumRuns(rows).totalCost;
    if (value === null) continue;
    parts.push({ key: k, label: k === null || !rows[0] ? '' : (label(rows[0]) ?? ''), value });
  }
  return parts.sort(
    (a, b) =>
      b.value - a.value ||
      Number(a.key === null) - Number(b.key === null) ||
      byName(a.label, b.label),
  );
}

export function foldAgentPerf(input: PerfInput): AgentPerf {
  const usageByAgent = groupBy(input.usage, (r) => r.agentId);
  const findingsByAgent = groupBy(input.findings, (r) => r.agentId);
  const recentByAgent = groupBy(input.recent, (r) => r.agentId);

  const agents: AgentPerfRow[] = [];
  for (const [agentId, usage] of usageByAgent) {
    if (agentId === null) continue;
    const findings = findingsByAgent.get(agentId) ?? [];
    agents.push(toPerfRow(agentId, usage, findings, recentByAgent.get(agentId) ?? []));
  }
  agents.sort(compareAgentRows);

  const total = sumRuns(input.usage);
  const found = sumFindings(input.findings);
  const [mostActive] = [...agents].sort(
    (a, b) => b.runs - a.runs || byName(a.agent_name, b.agent_name),
  );
  const previous = input.previousCost.runs > 0 ? input.previousCost.sum : null;

  return {
    summary: {
      runs: total.runs,
      total_cost_usd: total.totalCost,
      avg_accept_rate: ratio(found.accepted, found.accepted + found.dismissed),
      most_active_agent: mostActive?.agent_name ?? null,
      most_active_agent_id: mostActive?.agent_id ?? null,
      most_active_runs: mostActive?.runs ?? null,
      accepted: found.accepted,
      dismissed: found.dismissed,
      runs_without_cost: total.runsWithoutCost,
      cost_delta_usd:
        total.totalCost === null || previous === null ? null : total.totalCost - previous,
      runs_over_time: toRunLine(input.runIntervals, input.now, input.period),
    },
    agents,
    cost_by_agent: costSplit(input.usage, (r) => r.agentId, (r) => r.agentName),
    cost_by_model: costSplit(input.usage, (r) => r.runModel, (r) => r.runModel),
    period_days: Number(input.period),
    period_start: periodStart(input.now, input.period).toISOString(),
    deleted_agents: toDeletedAgents(
      usageByAgent.get(null) ?? [],
      findingsByAgent.get(null) ?? [],
    ),
  };
}

// ---- one agent ---------------------------------------------------------------

export interface AgentStatsInput {
  agent: { id: string; name: string };
  now: Date;
  period: StatsPeriod;
  /** Usage rows of this agent only. */
  usage: RunUsageRow[];
  findings: SeverityUsage[];
  categories: CategoryCount[];
  severity: IntervalSeverity[];
  /** Already ordered and limited by the query. */
  skills: SkillRuns[];
  /** Newest first. */
  recent: RecentScore[];
}

export function foldAgentStats(input: AgentStatsInput): AgentStats {
  const r = sumRuns(input.usage);
  const f = sumFindings(input.findings);
  const decided = f.accepted + f.dismissed;
  return {
    agent_id: input.agent.id,
    agent_name: input.agent.name,
    runs: r.runs,
    findings_total: f.total,
    accepted: f.accepted,
    dismissed: f.dismissed,
    pending: f.total - decided,
    accept_rate: ratio(f.accepted, decided),
    dismiss_rate: ratio(f.dismissed, decided),
    avg_findings_per_run: ratio(f.total, r.localRuns),
    total_cost_usd: r.totalCost,
    avg_cost_usd: r.avgCost,
    avg_latency_ms: r.avgDuration,
    findings_by_severity: f.bySeverity,
    trend: input.recent
      .flatMap((x) =>
        x.score === null ? [] : [{ label: x.ranAt.toISOString().slice(0, 10), value: x.score }],
      )
      .reverse(),
    period_days: Number(input.period),
    period_start: periodStart(input.now, input.period).toISOString(),
    runs_without_cost: r.runsWithoutCost,
    top_skills: input.skills.map((s) => ({
      skill_id: s.skillId,
      name: s.name,
      runs: s.runs,
      share: ratio(s.runs, r.localRuns) ?? 0,
    })),
    severity_buckets: toSeverityBuckets(input.severity, input.now, input.period),
    findings_by_category: [...input.categories].sort(
      (a, b) => b.count - a.count || byName(a.category, b.category),
    ),
  };
}
