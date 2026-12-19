import { and, asc, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { CiVerdict, type CiInstallationRow, type CiRunRow } from '@devdigest/shared';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { CiRepoInfo, GhaInstallation } from './ports.js';
import type { CiMemoryRecord } from './domain/memory.js';

export interface NewCiRun {
  installationId: string;
  workspaceId: string;
  agentId: string;
  /** Model the run used (artifact first, else the agent's current model). */
  model: string;
  manifestSha: string | null;
  runnerVersion: string | null;
  nodeVersion: string | null;
  githubRunId: number;
  prNumber: number | null;
  prId: string | null;
  headSha: string;
  githubUrl: string | null;
  verdict: CiVerdict;
  critical: number | null;
  warning: number | null;
  suggestion: number | null;
  findingsCount: number | null;
  costUsd: number | null;
  durationMs: number | null;
  ranAt: Date;
}

const toVerdict = (v: string | null): CiVerdict => {
  const parsed = CiVerdict.safeParse(v);
  return parsed.success ? parsed.data : 'no_result';
};

/** Data access for the export-to-CI feature: `ci_installations`, `ci_runs` (+ the linked `agent_runs`). */
export class CiRepository {
  constructor(private db: Db) {}

  /** The repo's memory records for `memory.jsonl` (SPEC-09 AC-8): not stale / revoked, oldest first. */
  async memoryForExport(workspaceId: string, repoId: string): Promise<CiMemoryRecord[]> {
    return this.db
      .select({
        id: t.memory.id,
        content: t.memory.content,
        scope: t.memory.scope,
        kind: t.memory.kind,
        status: t.memory.status,
        origin: t.memory.origin,
        originRef: t.memory.originRef,
        author: t.memory.author,
        createdAt: t.memory.createdAt,
      })
      .from(t.memory)
      .where(
        and(
          eq(t.memory.workspaceId, workspaceId),
          eq(t.memory.repoId, repoId),
          notInArray(t.memory.status, ['stale', 'revoked']),
        ),
      )
      .orderBy(asc(t.memory.createdAt), asc(t.memory.id));
  }

  async getRepo(workspaceId: string, repoId: string): Promise<CiRepoInfo | undefined> {
    const [row] = await this.db
      .select({
        id: t.repos.id,
        owner: t.repos.owner,
        name: t.repos.name,
        fullName: t.repos.fullName,
        defaultBranch: t.repos.defaultBranch,
      })
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row;
  }

  /** One installation per (agent, repo): a re-install bumps the timestamp and version. */
  async upsertInstallation(input: {
    agentId: string;
    repo: string;
    githubRepoId: number;
    workflowVersion: number;
  }): Promise<string> {
    const [row] = await this.db
      .insert(t.ciInstallations)
      .values({
        agentId: input.agentId,
        repo: input.repo,
        targetType: 'gha',
        workflowVersion: input.workflowVersion,
        githubRepoId: input.githubRepoId,
      })
      .onConflictDoUpdate({
        target: [t.ciInstallations.agentId, t.ciInstallations.repo],
        set: {
          installedAt: sql`now()`,
          workflowVersion: input.workflowVersion,
          githubRepoId: input.githubRepoId,
        },
      })
      .returning({ id: t.ciInstallations.id });
    return row!.id;
  }

  async listGhaInstallations(workspaceId: string): Promise<GhaInstallation[]> {
    return this.db
      .select({
        id: t.ciInstallations.id,
        repo: t.ciInstallations.repo,
        githubRepoId: t.ciInstallations.githubRepoId,
        agentId: t.agents.id,
        agentName: t.agents.name,
        agentModel: t.agents.model,
      })
      .from(t.ciInstallations)
      .innerJoin(t.agents, eq(t.agents.id, t.ciInstallations.agentId))
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.ciInstallations.targetType, 'gha')));
  }

  async knownRunIds(installationId: string): Promise<Set<number>> {
    const rows = await this.db
      .select({ id: t.ciRuns.githubRunId })
      .from(t.ciRuns)
      .where(eq(t.ciRuns.ciInstallationId, installationId));
    return new Set(rows.flatMap((r) => (r.id === null ? [] : [r.id])));
  }

  /** The imported PR (if any) behind `owner/name#number`. */
  async findPullId(workspaceId: string, repoFullName: string, prNumber: number): Promise<string | null> {
    const [row] = await this.db
      .select({ id: t.pullRequests.id })
      .from(t.pullRequests)
      .innerJoin(t.repos, eq(t.repos.id, t.pullRequests.repoId))
      .where(
        and(
          eq(t.pullRequests.workspaceId, workspaceId),
          eq(t.repos.fullName, repoFullName),
          eq(t.pullRequests.number, prNumber),
        ),
      );
    return row?.id ?? null;
  }

  /**
   * Store one ingested run: `ci_runs` + its `agent_runs` (source 'ci', pr_id NULL so
   * the PR view never sees it) in ONE transaction. Returns false when the run was already stored.
   */
  async insertCiRun(run: NewCiRun): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [ci] = await tx
        .insert(t.ciRuns)
        .values({
          ciInstallationId: run.installationId,
          prNumber: run.prNumber,
          prId: run.prId,
          headSha: run.headSha,
          githubRunId: run.githubRunId,
          githubUrl: run.githubUrl,
          status: run.verdict,
          critical: run.critical,
          warning: run.warning,
          suggestion: run.suggestion,
          findingsCount: run.findingsCount,
          costUsd: run.costUsd,
          ranAt: run.ranAt,
          source: 'gha',
          manifestSha: run.manifestSha,
          runnerVersion: run.runnerVersion,
          nodeVersion: run.nodeVersion,
        })
        .onConflictDoNothing()
        .returning({ id: t.ciRuns.id });
      if (!ci) return false;
      const [agentRun] = await tx
        .insert(t.agentRuns)
        .values({
          workspaceId: run.workspaceId,
          agentId: run.agentId,
          prId: null,
          source: 'ci',
          status: run.verdict === 'no_result' ? 'failed' : 'done',
          provider: 'openrouter',
          model: run.model,
          costUsd: run.costUsd,
          durationMs: run.durationMs,
          findingsCount: run.findingsCount,
          ranAt: run.ranAt,
        })
        .returning({ id: t.agentRuns.id });
      await tx.update(t.ciRuns).set({ agentRunId: agentRun!.id }).where(eq(t.ciRuns.id, ci.id));
      return true;
    });
  }

  /** CI runs of the workspace, newest first (optionally one agent's). */
  async listRuns(
    workspaceId: string,
    opts: { agentId?: string; limit: number },
  ): Promise<CiRunRow[]> {
    const rows = await this.db
      .select({
        id: t.ciRuns.id,
        ranAt: t.ciRuns.ranAt,
        repo: t.ciInstallations.repo,
        prNumber: t.ciRuns.prNumber,
        prTitle: t.pullRequests.title,
        agentId: t.agentRuns.agentId,
        agentName: t.agents.name,
        status: t.ciRuns.status,
        critical: t.ciRuns.critical,
        warning: t.ciRuns.warning,
        suggestion: t.ciRuns.suggestion,
        costUsd: t.ciRuns.costUsd,
        durationMs: t.agentRuns.durationMs,
        githubUrl: t.ciRuns.githubUrl,
        headSha: t.ciRuns.headSha,
        model: t.agentRuns.model,
        runnerVersion: t.ciRuns.runnerVersion,
        nodeVersion: t.ciRuns.nodeVersion,
        manifestSha: t.ciRuns.manifestSha,
      })
      .from(t.ciRuns)
      .innerJoin(t.agentRuns, eq(t.agentRuns.id, t.ciRuns.agentRunId))
      .leftJoin(t.agents, eq(t.agents.id, t.agentRuns.agentId))
      .leftJoin(t.ciInstallations, eq(t.ciInstallations.id, t.ciRuns.ciInstallationId))
      .leftJoin(t.pullRequests, eq(t.pullRequests.id, t.ciRuns.prId))
      .where(
        and(
          eq(t.agentRuns.workspaceId, workspaceId),
          opts.agentId ? eq(t.agentRuns.agentId, opts.agentId) : undefined,
        ),
      )
      .orderBy(desc(t.ciRuns.ranAt), desc(t.ciRuns.id))
      .limit(opts.limit);
    return rows.map((r) => ({
      id: r.id,
      ran_at: r.ranAt?.toISOString() ?? null,
      repo: r.repo,
      pr_number: r.prNumber,
      pr_title: r.prTitle,
      agent_id: r.agentId,
      agent_name: r.agentName,
      verdict: toVerdict(r.status),
      critical: r.critical,
      warning: r.warning,
      suggestion: r.suggestion,
      cost_usd: r.costUsd,
      duration_ms: r.durationMs,
      job_url: r.githubUrl,
      head_sha: r.headSha,
      model: r.model,
      runner_version: r.runnerVersion,
      node_version: r.nodeVersion,
      manifest_sha: r.manifestSha,
    }));
  }

  /** An agent's installations (agent must belong to the workspace), with the newest run's verdict. */
  async listInstallations(workspaceId: string, agentId: string): Promise<CiInstallationRow[]> {
    const rows = await this.db
      .select({
        id: t.ciInstallations.id,
        repo: t.ciInstallations.repo,
        repoId: t.repos.id,
        targetType: t.ciInstallations.targetType,
        workflowVersion: t.ciInstallations.workflowVersion,
        installedAt: t.ciInstallations.installedAt,
      })
      .from(t.ciInstallations)
      .innerJoin(t.agents, eq(t.agents.id, t.ciInstallations.agentId))
      .leftJoin(
        t.repos,
        and(eq(t.repos.fullName, t.ciInstallations.repo), eq(t.repos.workspaceId, workspaceId)),
      )
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.ciInstallations.agentId, agentId)))
      .orderBy(desc(t.ciInstallations.installedAt));
    if (rows.length === 0) return [];
    const runs = await this.db
      .select({ installationId: t.ciRuns.ciInstallationId, status: t.ciRuns.status })
      .from(t.ciRuns)
      .where(
        inArray(
          t.ciRuns.ciInstallationId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(desc(t.ciRuns.ranAt), desc(t.ciRuns.id));
    const latest = new Map<string, string | null>();
    for (const r of runs) {
      if (r.installationId && !latest.has(r.installationId)) latest.set(r.installationId, r.status);
    }
    return rows.map((r) => ({
      id: r.id,
      repo: r.repo,
      repo_id: r.repoId,
      target_type: r.targetType,
      workflow_version: r.workflowVersion,
      installed_at: r.installedAt.toISOString(),
      latest_verdict: latest.has(r.id) ? toVerdict(latest.get(r.id) ?? null) : null,
    }));
  }
}
