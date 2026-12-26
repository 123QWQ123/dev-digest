import { describe, it, expect } from 'vitest';
import {
  bucketPlan,
  foldAgentPerf,
  foldAgentStats,
  periodStart,
  previousPeriod,
  runLinePlan,
  toRunLine,
  toSeverityBuckets,
  type FindingUsageRow,
  type PerfInput,
  type RunUsageRow,
} from '../src/modules/agents/domain/stats.js';

/** Pure counting rules of SPEC-10, on a fixed clock. */

const NOW = new Date('2026-01-15T10:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

function usage(over: Partial<RunUsageRow> = {}): RunUsageRow {
  return {
    agentId: 'a1',
    agentName: 'Alpha',
    provider: 'openrouter',
    agentModel: 'm-current',
    runModel: 'm1',
    runs: 1,
    localRuns: 1,
    knownCostRuns: 1,
    costSum: 0.1,
    timedRuns: 1,
    durationSum: 1000,
    lastRunAt: ago(HOUR),
    ...over,
  };
}

const finding = (over: Partial<FindingUsageRow> = {}): FindingUsageRow => ({
  agentId: 'a1',
  severity: 'WARNING',
  findings: 1,
  accepted: 0,
  dismissed: 0,
  ...over,
});

const perf = (over: Partial<PerfInput> = {}) =>
  foldAgentPerf({
    now: NOW,
    period: '30',
    usage: [],
    findings: [],
    recent: [],
    previousCost: { sum: null, runs: 0 },
    runIntervals: [],
    ...over,
  });

describe('periods', () => {
  it('AC-1: a period starts that many days before now, the previous one ends there', () => {
    // "1 day" is the last 24 hours, not today since midnight (D2)
    expect(periodStart(NOW, '1')).toEqual(new Date('2026-01-14T10:00:00.000Z'));
    // the previous period has the same length and ends where the current one starts
    expect(previousPeriod(NOW, '7')).toEqual({
      from: new Date('2026-01-01T10:00:00.000Z'),
      to: new Date('2026-01-08T10:00:00.000Z'),
    });
  });
});

describe('served period start', () => {
  const STARTS = [
    ['1', '2026-01-14T10:00:00.000Z'],
    ['7', '2026-01-08T10:00:00.000Z'],
    ['30', '2025-12-16T10:00:00.000Z'],
  ] as const;

  it.each(STARTS)('AC-28: period_start of the page is now minus %s × 24 h', (period, start) => {
    // the range on the page starts where the counted period starts
    expect(perf({ period }).period_start).toBe(start);
  });

  it.each(STARTS)('AC-28: period_start of one agent is now minus %s × 24 h', (period, start) => {
    const res = foldAgentStats({
      agent: { id: 'a1', name: 'Alpha' },
      now: NOW,
      period,
      usage: [],
      findings: [],
      categories: [],
      severity: [],
      skills: [],
      recent: [],
    });
    // the range on the agent tab starts where the counted period starts, also without runs
    expect(res.period_start).toBe(start);
  });
});

describe('unknown and free cost', () => {
  it('AC-5: unknown cost is left out and counted', () => {
    const res = perf({ usage: [usage({ runs: 3, knownCostRuns: 1, costSum: 0.1 })] });
    // the average is over the runs with a known cost only, never over all runs
    expect(res.agents[0]).toMatchObject({ total_cost_usd: 0.1, avg_cost_usd: 0.1, runs_without_cost: 2 });
    // the page total reports the same runs without cost
    expect(res.summary).toMatchObject({ total_cost_usd: 0.1, runs_without_cost: 2 });
  });

  it('AC-5: no known cost gives null, a free run gives 0', () => {
    const unknown = perf({ usage: [usage({ knownCostRuns: 0, costSum: null })] });
    // unknown is not zero
    expect(unknown.summary.total_cost_usd).toBeNull();
    const free = perf({ usage: [usage({ costSum: 0 })] });
    // a free model has a known cost of 0
    expect(free.summary.total_cost_usd).toBe(0);
  });
});

describe('summary', () => {
  it('AC-8: accept rate is pooled over all findings and the most active agent wins a tie by name', () => {
    const res = perf({
      usage: [
        usage({ agentId: 'b', agentName: 'Beta', runs: 3 }),
        usage({ agentId: 'a', agentName: 'Alpha', runs: 3 }),
      ],
      findings: [
        finding({ agentId: 'a', accepted: 1 }),
        finding({ agentId: 'b', findings: 4, accepted: 1, dismissed: 3 }),
      ],
    });
    // 2 accepted of 5 decided, not the mean of the two agent rates (0.625)
    expect(res.summary).toMatchObject({ avg_accept_rate: 0.4, accepted: 2, dismissed: 3 });
    // equal run counts: the first by name
    expect(res.summary).toMatchObject({ most_active_agent: 'Alpha', most_active_runs: 3, runs: 6 });
  });

  it('AC-33: id of the most active agent, the first by name on a tie', () => {
    const res = perf({
      usage: [
        usage({ agentId: 'b', agentName: 'Beta', runs: 3 }),
        usage({ agentId: 'a', agentName: 'Alpha', runs: 3 }),
      ],
    });
    // the id belongs to the same row as the name on the most active card
    expect(res.summary).toMatchObject({ most_active_agent: 'Alpha', most_active_agent_id: 'a' });
  });

  it('AC-33: two agents with the same name give the id of the more active one', () => {
    const res = perf({
      usage: [
        usage({ agentId: 'x', agentName: 'Alpha', runs: 2 }),
        usage({ agentId: 'y', agentName: 'Alpha', runs: 5 }),
      ],
    });
    // names are not unique, so only the id says whose ring colour the card takes
    expect(res.summary).toMatchObject({ most_active_agent_id: 'y', most_active_runs: 5 });
  });

  it('AC-8: only deleted agents have runs, so there is no most active agent', () => {
    const res = perf({ usage: [usage({ agentId: null, agentName: null })] });
    // "Deleted agents" is a sum of several agents, not an agent
    expect(res.summary).toMatchObject({ most_active_agent: null, most_active_runs: null, runs: 1 });
    // AC-33: without a most active agent there is no id to colour an icon by
    expect(res.summary.most_active_agent_id).toBeNull();
  });

  it('AC-9: signed difference to the known cost of the previous period', () => {
    const now = [usage({ costSum: 0.5 })];
    // spent more than before: positive
    expect(perf({ usage: now, previousCost: { sum: 0.29, runs: 2 } }).summary.cost_delta_usd).toBeCloseTo(0.21);
    // spent less than before: negative
    expect(perf({ usage: now, previousCost: { sum: 0.6, runs: 1 } }).summary.cost_delta_usd).toBeCloseTo(-0.1);
    // a known previous cost of 0 is still a known cost
    expect(perf({ usage: now, previousCost: { sum: 0, runs: 1 } }).summary.cost_delta_usd).toBeCloseTo(0.5);
  });

  it('AC-9: null without a known cost in the previous or in the current period', () => {
    // nothing known before: no difference to show
    expect(perf({ usage: [usage()] }).summary.cost_delta_usd).toBeNull();
    const unknownNow = perf({
      usage: [usage({ knownCostRuns: 0, costSum: null })],
      previousCost: { sum: 0.3, runs: 1 },
    });
    // D5: every run of the current period has an unknown cost
    expect(unknownNow.summary.cost_delta_usd).toBeNull();
  });
});

describe('agent table', () => {
  it('AC-11: rate high to low, no rate last, then runs high to low, then name', () => {
    const row = (id: string, name: string, runs: number) => usage({ agentId: id, agentName: name, runs });
    const rated = (id: string, accepted: number, dismissed: number) =>
      finding({ agentId: id, findings: accepted + dismissed, accepted, dismissed });
    const res = perf({
      usage: [row('n', 'Nobody', 99), row('z', 'Zed', 7), row('f', 'Few', 5), row('b', 'Bee', 7), row('t', 'Top', 1)],
      findings: [rated('z', 1, 1), rated('f', 1, 1), rated('b', 1, 1), rated('t', 9, 1)],
    });
    // Top 90%; then the 50% agents: 7 runs (Bee before Zed), then 5 runs; no rate last despite 99 runs
    expect(res.agents.map((a) => a.agent_name)).toEqual(['Top', 'Bee', 'Zed', 'Few', 'Nobody']);
  });

  it('AC-10: one row per agent with its current config, whatever models its runs used', () => {
    const res = perf({
      usage: [
        usage({ runModel: 'm1', runs: 2, localRuns: 1, timedRuns: 2, durationSum: 3000, lastRunAt: ago(DAY) }),
        usage({ runModel: 'm2', runs: 1, localRuns: 1, timedRuns: 0, durationSum: null, lastRunAt: ago(HOUR) }),
      ],
      findings: [finding({ findings: 4 })],
      recent: [
        { agentId: 'a1', findings: 3 },
        { agentId: 'a1', findings: 1 },
      ],
    });
    // several models stay one row; the average duration leaves out runs without one
    expect(res.agents).toHaveLength(1);
    expect(res.agents[0]).toMatchObject({
      runs: 3,
      model: 'm-current',
      avg_latency_ms: 1500,
      last_run_at: ago(HOUR).toISOString(),
      // local findings ÷ local runs
      avg_findings_per_run: 2,
      // newest-first input is returned oldest → newest
      trend: [1, 3],
    });
  });
});

describe('cost split', () => {
  it('AC-13: split by agent and by the model of the run, each high to low', () => {
    const res = perf({
      usage: [
        usage({ agentId: 'a', agentName: 'Alpha', runModel: 'm1', costSum: 0.1 }),
        usage({ agentId: 'a', agentName: 'Alpha', runModel: 'm2', costSum: 0.4 }),
        usage({ agentId: 'b', agentName: 'Beta', runModel: 'm1', costSum: 0.2 }),
        usage({ agentId: 'c', agentName: 'Free', runModel: null, costSum: 0 }),
        usage({ agentId: 'd', agentName: 'Unpriced', runModel: 'm3', knownCostRuns: 0, costSum: null }),
        usage({ agentId: null, agentName: null, runModel: 'm2', costSum: 0.3 }),
      ],
    });
    // a free part stays, an unknown-only part is left out, deleted agents take their place by value
    expect(res.cost_by_agent.map((s) => [s.key, s.label])).toEqual([
      ['a', 'Alpha'],
      [null, ''],
      ['b', 'Beta'],
      ['c', 'Free'],
    ]);
    expect(res.cost_by_agent[0]!.value).toBeCloseTo(0.5);
    // one agent's two models are separate parts; an unknown model has no key
    expect(res.cost_by_model.map((s) => s.key)).toEqual(['m2', 'm1', null]);
    expect(res.cost_by_model[0]!.value).toBeCloseTo(0.7);
  });
});

describe('deleted agents', () => {
  it('AC-14: runs of deleted agents are one separate sum and the rows add up to the total', () => {
    const res = perf({
      usage: [
        usage({ runs: 2 }),
        usage({ agentId: null, agentName: null, runModel: 'm1', runs: 1, costSum: 0.2 }),
        usage({ agentId: null, agentName: null, runModel: 'm2', runs: 2, knownCostRuns: 1, costSum: 0.3 }),
      ],
      findings: [finding({ agentId: null, findings: 2, accepted: 1, dismissed: 1 })],
    });
    // not a row of the agent table
    expect(res.agents.map((a) => a.agent_id)).toEqual(['a1']);
    expect(res.deleted_agents).toMatchObject({
      runs: 3,
      accepted: 1,
      dismissed: 1,
      accept_rate: 0.5,
      total_cost_usd: 0.5,
      avg_cost_usd: 0.25,
      runs_without_cost: 1,
    });
    // rows + deleted row = total
    expect(res.summary.runs).toBe(res.agents[0]!.runs + res.deleted_agents!.runs);
  });

  it('AC-14: no deleted agents, no extra row', () => {
    // nothing to sum
    expect(perf({ usage: [usage()] }).deleted_agents).toBeNull();
  });
});

describe('severity over time', () => {
  it('AC-16: 6 × 4 hours for 1 day, 7 × 1 day for 7 days, 5 buckets for 30 days', () => {
    // the intervals of the spec
    expect(bucketPlan('1')).toEqual({ intervalMs: 4 * HOUR, count: 6 });
    expect(bucketPlan('7')).toEqual({ intervalMs: DAY, count: 7 });
    expect(bucketPlan('30')).toEqual({ intervalMs: 7 * DAY, count: 5 });
  });

  it('AC-16: oldest → newest with zeros, the oldest 30-day interval is 2 days long', () => {
    const buckets = toSeverityBuckets(
      [
        { index: 0, severity: 'CRITICAL', findings: 2 },
        { index: -1, severity: 'CRITICAL', findings: 1 },
        { index: 4, severity: 'SUGGESTION', findings: 3 },
        { index: 9, severity: 'SUGGESTION', findings: 1 },
      ],
      NOW,
      '30',
    );
    // counted back from now, the oldest one cut at the start of the period
    expect(buckets).toHaveLength(5);
    expect(buckets[0]).toEqual({
      from: ago(30 * DAY).toISOString(),
      to: ago(28 * DAY).toISOString(),
      CRITICAL: 0,
      WARNING: 0,
      SUGGESTION: 4,
    });
    // a run stamped ahead of the clock belongs to the newest interval
    expect(buckets[4]).toEqual({
      from: ago(7 * DAY).toISOString(),
      to: NOW.toISOString(),
      CRITICAL: 3,
      WARNING: 0,
      SUGGESTION: 0,
    });
  });
});

describe('runs over time', () => {
  it('AC-27: 6 × 4 hours, 7 × 1 day, 30 × 1 day', () => {
    // equal intervals, daily also for 30 days
    expect(runLinePlan('1')).toEqual({ intervalMs: 4 * HOUR, count: 6 });
    expect(runLinePlan('7')).toEqual({ intervalMs: DAY, count: 7 });
    expect(runLinePlan('30')).toEqual({ intervalMs: DAY, count: 30 });
  });

  it('AC-27: oldest → newest, empty intervals kept as zeros', () => {
    const line = toRunLine(
      [
        { index: 0, runs: 2 },
        { index: 2, runs: 1 },
        { index: 7, runs: 1 },
      ],
      NOW,
      '7',
    );
    // index 7 (exactly at the period start) is clamped into the oldest interval
    expect(line.map((p) => p.runs)).toEqual([1, 0, 0, 0, 1, 0, 2]);
    // the first interval starts where the period starts and the last ends now
    expect([line[0]!.from, line[6]!.to]).toEqual([ago(7 * DAY).toISOString(), NOW.toISOString()]);
  });
});

describe('agent stats', () => {
  it('AC-5: totals, unknown cost and skill share of one agent', () => {
    const res = foldAgentStats({
      agent: { id: 'a1', name: 'Alpha' },
      now: NOW,
      period: '7',
      usage: [usage({ runs: 4, localRuns: 2, knownCostRuns: 2, costSum: 0.4 })],
      findings: [finding({ findings: 3, accepted: 1 })],
      categories: [
        { category: 'bug', count: 1 },
        { category: 'test', count: 2 },
      ],
      severity: [],
      skills: [{ skillId: 's1', name: 'one', runs: 1 }],
      recent: [
        { ranAt: ago(HOUR), score: 90 },
        { ranAt: ago(2 * DAY), score: null },
        { ranAt: ago(3 * DAY), score: 70 },
      ],
    });
    expect(res).toMatchObject({
      period_days: 7,
      runs: 4,
      runs_without_cost: 2,
      total_cost_usd: 0.4,
      avg_cost_usd: 0.2,
      // findings are local: 3 over 2 local runs, not over 4
      avg_findings_per_run: 1.5,
      pending: 2,
      // AC-15: share of the local counted runs
      top_skills: [{ skill_id: 's1', name: 'one', runs: 1, share: 0.5 }],
      // AC-17: high to low
      findings_by_category: [
        { category: 'test', count: 2 },
        { category: 'bug', count: 1 },
      ],
      // oldest → newest, runs without a score skipped
      trend: [
        { label: '2026-01-12', value: 70 },
        { label: '2026-01-15', value: 90 },
      ],
    });
  });

  it('AC-6: no runs and no decided findings give null rates, never 0', () => {
    const res = foldAgentStats({
      agent: { id: 'a1', name: 'Alpha' },
      now: NOW,
      period: '1',
      usage: [],
      findings: [],
      categories: [],
      severity: [],
      skills: [],
      recent: [],
    });
    // "—" in the UI
    expect(res).toMatchObject({ runs: 0, accept_rate: null, total_cost_usd: null, avg_latency_ms: null });
    // the intervals are still there, all zero
    expect(res.severity_buckets).toHaveLength(6);
  });
});
