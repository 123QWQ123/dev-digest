import { sql, type SQL } from 'drizzle-orm';
import type { AgentRunHistoryItem, CategoryCount } from '@devdigest/shared';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import type {
  FindingUsageRow,
  IntervalRuns,
  IntervalSeverity,
  KnownCost,
  RecentFindingCount,
  RecentScore,
  RunUsageRow,
  SkillRuns,
} from '../domain/stats.js';

/**
 * Read queries of the usage stats (SPEC-10). Every query is workspace-scoped; all values are
 * bound parameters. The cards of `GET /agents` have their own queries in `../repository.ts`.
 */

/** A counted run (`r`): done and started at or after `from`, local or CI. */
function counted(workspaceId: string, from: Date): SQL {
  return sql`r.workspace_id = ${workspaceId}
        AND r.status = 'done'
        AND r.ran_at >= ${from.toISOString()}::timestamptz`;
}

function forAgent(agentId: string | undefined): SQL {
  return agentId ? sql`AND r.agent_id = ${agentId}` : sql``;
}

/** Age of the interval `r.ran_at` falls in, counted back from `now` (0 = newest). */
function intervalIndex(now: Date, intervalMs: number): SQL {
  return sql`floor(extract(epoch FROM (${now.toISOString()}::timestamptz - r.ran_at)) * 1000 / ${intervalMs}::float8)::int`;
}

function toNumber(value: number | null): number | null {
  return value == null ? null : Number(value);
}

export class AgentStatsRepository {
  constructor(private db: Db) {}

  /** Counted runs grouped by agent and by the run's model, with the agent's current config. */
  async runUsage(workspaceId: string, from: Date, agentId?: string): Promise<RunUsageRow[]> {
    const rows = await this.db.execute<{
      agent_id: string | null;
      agent_name: string | null;
      provider: string | null;
      agent_model: string | null;
      run_model: string | null;
      runs: number;
      local_runs: number;
      known_cost_runs: number;
      cost_sum: number | null;
      timed_runs: number;
      duration_sum: number | null;
      last_run_ms: number;
    }>(sql`
      SELECT r.agent_id, a.name AS agent_name, a.provider, a.model AS agent_model, r.model AS run_model,
             count(*)::int AS runs,
             count(*) FILTER (WHERE r.source = 'local')::int AS local_runs,
             count(r.cost_usd)::int AS known_cost_runs,
             sum(r.cost_usd)::float8 AS cost_sum,
             count(r.duration_ms)::int AS timed_runs,
             sum(r.duration_ms)::float8 AS duration_sum,
             (extract(epoch FROM max(r.ran_at)) * 1000)::float8 AS last_run_ms
      FROM ${t.agentRuns} r
      LEFT JOIN ${t.agents} a ON a.id = r.agent_id AND a.workspace_id = r.workspace_id
      WHERE ${counted(workspaceId, from)}
        ${forAgent(agentId)}
      GROUP BY r.agent_id, a.name, a.provider, a.model, r.model
    `);
    return rows.map((r) => ({
      agentId: r.agent_id,
      agentName: r.agent_name,
      provider: r.provider,
      agentModel: r.agent_model,
      runModel: r.run_model,
      runs: Number(r.runs),
      localRuns: Number(r.local_runs),
      knownCostRuns: Number(r.known_cost_runs),
      costSum: toNumber(r.cost_sum),
      timedRuns: Number(r.timed_runs),
      durationSum: toNumber(r.duration_sum),
      lastRunAt: new Date(Number(r.last_run_ms)),
    }));
  }

  /** Sum and number of the known costs of done runs in `[from, to)`. */
  async knownCostBetween(workspaceId: string, from: Date, to: Date): Promise<KnownCost> {
    const [row] = await this.db.execute<{ sum: number | null; runs: number }>(sql`
      SELECT sum(r.cost_usd)::float8 AS sum, count(r.cost_usd)::int AS runs
      FROM ${t.agentRuns} r
      WHERE ${counted(workspaceId, from)}
        AND r.ran_at < ${to.toISOString()}::timestamptz
    `);
    return { sum: toNumber(row?.sum ?? null), runs: Number(row?.runs ?? 0) };
  }

  /** Findings of local counted runs per agent and severity, with decision counts. */
  async findingUsage(workspaceId: string, from: Date, agentId?: string): Promise<FindingUsageRow[]> {
    const rows = await this.db.execute<{
      agent_id: string | null;
      severity: string;
      findings: number;
      accepted: number;
      dismissed: number;
    }>(sql`
      SELECT r.agent_id, f.severity,
             count(*)::int AS findings,
             count(*) FILTER (WHERE f.accepted_at IS NOT NULL)::int AS accepted,
             count(*) FILTER (WHERE f.dismissed_at IS NOT NULL)::int AS dismissed
      FROM ${t.agentRuns} r
      JOIN ${t.reviews} rv ON rv.run_id = r.id
      JOIN ${t.findings} f ON f.review_id = rv.id
      WHERE ${counted(workspaceId, from)}
        AND r.source = 'local'
        ${forAgent(agentId)}
      GROUP BY r.agent_id, f.severity
    `);
    return rows.map((r) => ({
      agentId: r.agent_id,
      severity: r.severity,
      findings: Number(r.findings),
      accepted: Number(r.accepted),
      dismissed: Number(r.dismissed),
    }));
  }

  /** Findings count of each agent's latest `limit` counted runs, newest first. */
  async recentFindingCounts(
    workspaceId: string,
    from: Date,
    limit: number,
  ): Promise<RecentFindingCount[]> {
    const rows = await this.db.execute<{ agent_id: string; findings: number }>(sql`
      SELECT agent_id, findings FROM (
        SELECT r.agent_id, r.findings_count AS findings,
               row_number() OVER (PARTITION BY r.agent_id ORDER BY r.ran_at DESC, r.id DESC) AS n
        FROM ${t.agentRuns} r
        WHERE ${counted(workspaceId, from)}
          AND r.agent_id IS NOT NULL
          AND r.findings_count IS NOT NULL
      ) latest
      WHERE n <= ${limit}
      ORDER BY agent_id, n
    `);
    return rows.map((r) => ({ agentId: r.agent_id, findings: Number(r.findings) }));
  }

  /** Counted runs of the whole workspace per interval counted back from `now`. */
  async runsByInterval(
    workspaceId: string,
    from: Date,
    now: Date,
    intervalMs: number,
  ): Promise<IntervalRuns[]> {
    const rows = await this.db.execute<{ index: number; runs: number }>(sql`
      SELECT ${intervalIndex(now, intervalMs)} AS index, count(*)::int AS runs
      FROM ${t.agentRuns} r
      WHERE ${counted(workspaceId, from)}
      GROUP BY 1
    `);
    return rows.map((r) => ({ index: Number(r.index), runs: Number(r.runs) }));
  }

  /** Local findings of one agent per category. */
  async findingCategories(
    workspaceId: string,
    agentId: string,
    from: Date,
  ): Promise<CategoryCount[]> {
    const rows = await this.db.execute<{ category: string; count: number }>(sql`
      SELECT f.category, count(*)::int AS count
      FROM ${t.agentRuns} r
      JOIN ${t.reviews} rv ON rv.run_id = r.id
      JOIN ${t.findings} f ON f.review_id = rv.id
      WHERE ${counted(workspaceId, from)}
        AND r.source = 'local'
        ${forAgent(agentId)}
      GROUP BY f.category
    `);
    return rows.map((r) => ({ category: r.category, count: Number(r.count) }));
  }

  /**
   * One agent's findings per severity and interval: local findings plus the severity counts
   * stored with CI runs (a CI run without them adds nothing).
   */
  async severityByInterval(
    workspaceId: string,
    agentId: string,
    from: Date,
    now: Date,
    intervalMs: number,
  ): Promise<IntervalSeverity[]> {
    const rows = await this.db.execute<{ index: number; severity: string; findings: number }>(sql`
      SELECT index, severity, sum(n)::int AS findings FROM (
        SELECT ${intervalIndex(now, intervalMs)} AS index, f.severity, 1 AS n
        FROM ${t.agentRuns} r
        JOIN ${t.reviews} rv ON rv.run_id = r.id
        JOIN ${t.findings} f ON f.review_id = rv.id
        WHERE ${counted(workspaceId, from)}
          AND r.source = 'local'
          ${forAgent(agentId)}
        UNION ALL
        SELECT ${intervalIndex(now, intervalMs)} AS index, v.severity, v.n
        FROM ${t.agentRuns} r
        JOIN ${t.ciRuns} c ON c.agent_run_id = r.id
        CROSS JOIN LATERAL (
          VALUES ('CRITICAL', c.critical), ('WARNING', c.warning), ('SUGGESTION', c.suggestion)
        ) AS v(severity, n)
        WHERE ${counted(workspaceId, from)}
          AND r.source = 'ci'
          AND v.n IS NOT NULL
          ${forAgent(agentId)}
      ) parts
      GROUP BY index, severity
    `);
    return rows.map((r) => ({
      index: Number(r.index),
      severity: r.severity,
      findings: Number(r.findings),
    }));
  }

  /** Skills most often in the prompt of the agent's local counted runs. */
  async skillUsage(
    workspaceId: string,
    agentId: string,
    from: Date,
    limit: number,
  ): Promise<SkillRuns[]> {
    const rows = await this.db.execute<{ skill_id: string; name: string; runs: number }>(sql`
      SELECT s.id AS skill_id, s.name, count(*)::int AS runs
      FROM ${t.agentRuns} r
      JOIN ${t.runSkills} rs ON rs.run_id = r.id
      JOIN ${t.skills} s ON s.id = rs.skill_id AND s.workspace_id = r.workspace_id
      WHERE ${counted(workspaceId, from)}
        AND r.source = 'local'
        ${forAgent(agentId)}
      GROUP BY s.id, s.name
      ORDER BY runs DESC, s.name ASC
      LIMIT ${limit}
    `);
    return rows.map((r) => ({ skillId: r.skill_id, name: r.name, runs: Number(r.runs) }));
  }

  /** Scores of the agent's latest local counted runs, newest first. */
  async recentScores(
    workspaceId: string,
    agentId: string,
    from: Date,
    limit: number,
  ): Promise<RecentScore[]> {
    const rows = await this.db.execute<{ ran_ms: number; score: number | null }>(sql`
      SELECT (extract(epoch FROM r.ran_at) * 1000)::float8 AS ran_ms, r.score
      FROM ${t.agentRuns} r
      WHERE ${counted(workspaceId, from)}
        AND r.source = 'local'
        ${forAgent(agentId)}
      ORDER BY r.ran_at DESC, r.id DESC
      LIMIT ${limit}
    `);
    return rows.map((r) => ({ ranAt: new Date(Number(r.ran_ms)), score: toNumber(r.score) }));
  }

  /**
   * The agent's counted runs, newest first, after the run `cursor`. The cursor row is looked
   * up inside the same agent and workspace (a foreign or unknown id gives an empty page), and
   * compared in SQL because `ran_at` has microseconds a JS date would lose.
   */
  async runHistory(
    workspaceId: string,
    agentId: string,
    from: Date,
    cursor: string | undefined,
    limit: number,
  ): Promise<AgentRunHistoryItem[]> {
    const afterCursor = cursor
      ? sql`AND (r.ran_at, r.id) < (
            SELECT c.ran_at, c.id FROM ${t.agentRuns} c
            WHERE c.id = ${cursor} AND c.workspace_id = ${workspaceId} AND c.agent_id = ${agentId}
          )`
      : sql``;
    const rows = await this.db.execute<{
      run_id: string;
      ran_ms: number;
      source: string;
      pr_id: string | null;
      pr_number: number | null;
      tokens: number | null;
      cost_usd: number | null;
      findings: number | null;
      github_url: string | null;
    }>(sql`
      SELECT r.id AS run_id,
             (extract(epoch FROM r.ran_at) * 1000)::float8 AS ran_ms,
             r.source, r.pr_id,
             CASE WHEN r.source = 'ci' THEN ci.pr_number ELSE p.number END AS pr_number,
             CASE WHEN r.tokens_in IS NULL AND r.tokens_out IS NULL THEN NULL
                  ELSE coalesce(r.tokens_in, 0) + coalesce(r.tokens_out, 0) END AS tokens,
             r.cost_usd, r.findings_count AS findings, ci.github_url
      FROM ${t.agentRuns} r
      LEFT JOIN ${t.pullRequests} p ON p.id = r.pr_id AND p.workspace_id = r.workspace_id
      LEFT JOIN ${t.ciRuns} ci ON ci.agent_run_id = r.id
      WHERE ${counted(workspaceId, from)}
        ${forAgent(agentId)}
        ${afterCursor}
      ORDER BY r.ran_at DESC, r.id DESC
      LIMIT ${limit}
    `);
    return rows.map((r) => ({
      run_id: r.run_id,
      ran_at: new Date(Number(r.ran_ms)).toISOString(),
      source: r.source === 'ci' ? 'ci' : 'local',
      pr_id: r.pr_id,
      pr_number: toNumber(r.pr_number),
      tokens: toNumber(r.tokens),
      cost_usd: toNumber(r.cost_usd),
      findings: toNumber(r.findings),
      github_url: r.github_url,
    }));
  }
}
