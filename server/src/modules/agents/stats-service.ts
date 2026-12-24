import type {
  AgentPerf,
  AgentRunHistoryPage,
  AgentStats,
  StatsPeriod,
} from '@devdigest/shared';
import type { AgentsRepository } from './repository.js';
import type { AgentStatsRepository } from './repository/stats.repo.js';
import {
  foldAgentPerf,
  foldAgentStats,
  periodStart,
  previousPeriod,
  runLinePlan,
  bucketPlan,
} from './domain/stats.js';
import {
  PERF_TREND_RUNS,
  RUN_HISTORY_PAGE_SIZE,
  STATS_TREND_RUNS,
  TOP_SKILLS_LIMIT,
} from './constants.js';

/**
 * Usage stats over a chosen period (SPEC-10): the performance page, one agent's Stats tab and
 * its run history. The clock is read once per request. The card stats of `GET /agents` stay in
 * `AgentsService` (30 days, local runs).
 */
export class AgentStatsService {
  constructor(
    private agents: Pick<AgentsRepository, 'getById'>,
    private repo: AgentStatsRepository,
    private now: () => Date = () => new Date(),
  ) {}

  async performance(workspaceId: string, period: StatsPeriod): Promise<AgentPerf> {
    const now = this.now();
    const from = periodStart(now, period);
    const previous = previousPeriod(now, period);
    const [usage, findings, recent, previousCost, runIntervals] = await Promise.all([
      this.repo.runUsage(workspaceId, from),
      this.repo.findingUsage(workspaceId, from),
      this.repo.recentFindingCounts(workspaceId, from, PERF_TREND_RUNS),
      this.repo.knownCostBetween(workspaceId, previous.from, previous.to),
      this.repo.runsByInterval(workspaceId, from, now, runLinePlan(period).intervalMs),
    ]);
    return foldAgentPerf({ now, period, usage, findings, recent, previousCost, runIntervals });
  }

  /** undefined → 404. */
  async stats(
    workspaceId: string,
    agentId: string,
    period: StatsPeriod,
  ): Promise<AgentStats | undefined> {
    const agent = await this.agents.getById(workspaceId, agentId);
    if (!agent) return undefined;
    const now = this.now();
    const from = periodStart(now, period);
    const [usage, findings, categories, severity, skills, recent] = await Promise.all([
      this.repo.runUsage(workspaceId, from, agentId),
      this.repo.findingUsage(workspaceId, from, agentId),
      this.repo.findingCategories(workspaceId, agentId, from),
      this.repo.severityByInterval(workspaceId, agentId, from, now, bucketPlan(period).intervalMs),
      this.repo.skillUsage(workspaceId, agentId, from, TOP_SKILLS_LIMIT),
      this.repo.recentScores(workspaceId, agentId, from, STATS_TREND_RUNS),
    ]);
    return foldAgentStats({
      agent,
      now,
      period,
      usage,
      findings,
      categories,
      severity,
      skills,
      recent,
    });
  }

  /** One page of the agent's counted runs. undefined → 404. */
  async runHistory(
    workspaceId: string,
    agentId: string,
    period: StatsPeriod,
    cursor?: string,
  ): Promise<AgentRunHistoryPage | undefined> {
    if (!(await this.agents.getById(workspaceId, agentId))) return undefined;
    const from = periodStart(this.now(), period);
    // One row more than the page tells whether there is a next page.
    const rows = await this.repo.runHistory(
      workspaceId,
      agentId,
      from,
      cursor,
      RUN_HISTORY_PAGE_SIZE + 1,
    );
    const items = rows.slice(0, RUN_HISTORY_PAGE_SIZE);
    const last = rows.length > RUN_HISTORY_PAGE_SIZE ? items[items.length - 1] : undefined;
    return { items, next_cursor: last?.run_id ?? null };
  }
}
