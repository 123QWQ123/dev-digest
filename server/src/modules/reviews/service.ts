import type { Container } from '../../platform/container.js';
import type {
  AgentColumn,
  FindingActionKind,
  MemoryRecord,
  MultiAgentRun,
  RunEventKind,
  RunTrace,
} from '@devdigest/shared';
import { AppError, NotFoundError } from '../../platform/errors.js';
import type { AgentRow } from '../../db/rows.js';
import type { ReviewRepository } from './repository.js';
import { type ReviewDto, type ReviewDtoFinding, findingRowToDto } from './helpers.js';
import { buildMultiRun } from './multi-run.js';
import { ReviewRunExecutor, type Logger } from './run-executor.js';
import type { IntentService } from '../intent/index.js';
import type { ProjectContextResolver } from '../context/index.js';
import { actOnFinding as actOnFindingImpl, learnFinding } from './findings.js';
import { reviewToDto } from './helpers.js';

/** The container members this code actually uses (explicit deps, not a service locator). */
export type ReviewServiceDeps = Pick<
  Container,
  'agentsRepo' | 'runBus' | 'llm' | 'repoIntel' | 'git' | 'tokenizer'
>;

// Re-export DTO types + converters for backward-compatible imports from
// './service.js' (these previously lived here; logic now in ./helpers.ts).
export { findingRowToDto, reviewToDto } from './helpers.js';
export type { ReviewDto, ReviewDtoFinding } from './helpers.js';

/**
 * Review service (the core). Orchestrates:
 *   diff → assemblePrompt(system + repo-map + diff)
 *        → llm.completeStructured({ schema: Review }) (single-pass)
 *        → groundFindings(...) (citation gate — drops findings off the diff)
 *        → persist reviews + kept findings (+ grounding summary)
 *   while streaming RunEvents over container.runBus, and on completion writing
 *   the whole log as ONE RunTrace doc + an agent_runs row.
 *
 * Also: the finding accept/dismiss actions. The bulky run execution lives in
 * run-executor; this class keeps the public method surface.
 */
export class ReviewService {
  private repo: ReviewRepository;
  private agents: Container['agentsRepo'];
  private executor: ReviewRunExecutor;

  constructor(
    private container: ReviewServiceDeps,
    repo: ReviewRepository,
    intent: Pick<IntentService, 'getOrDerive'>,
    projectContext: ProjectContextResolver,
  ) {
    this.repo = repo;
    this.agents = container.agentsRepo;
    this.executor = new ReviewRunExecutor(container, this.repo, this.agents, intent, projectContext);
  }

  // ===========================================================================
  // Run a review for one or all enabled agents on a PR.
  // ===========================================================================

  /**
   * Resolve which agents to run. `all` → all enabled agents; else a single agent.
   */
  async resolveTargets(
    workspaceId: string,
    opts: { agentId?: string; all?: boolean },
  ): Promise<AgentRow[]> {
    if (opts.all) return this.agents.listEnabled(workspaceId);
    if (opts.agentId) {
      const agent = await this.agents.getById(workspaceId, opts.agentId);
      if (!agent) throw new NotFoundError('Agent not found');
      return [agent];
    }
    throw new AppError('invalid_run_request', 'Provide agentId or all:true', 400);
  }

  /**
   * Validate the agents chosen for a multi-agent run (before anything is
   * created, so a 400 leaves no rows behind). Disabled agents are accepted.
   */
  async resolveAgentSet(workspaceId: string, agentIds: string[]): Promise<AgentRow[]> {
    if (agentIds.length === 0) {
      throw new AppError('invalid_run_request', 'Select at least one agent', 400);
    }
    if (new Set(agentIds).size !== agentIds.length) {
      throw new AppError('invalid_run_request', 'Duplicate agent id', 400);
    }
    // In-memory compare so a malformed id never reaches a uuid cast in SQL.
    const byId = new Map((await this.agents.list(workspaceId)).map((a) => [a.id, a]));
    return agentIds.map((id) => {
      const agent = byId.get(id);
      if (!agent) throw new AppError('invalid_run_request', 'Unknown agent', 400);
      return agent;
    });
  }

  /** Delete a whole review run (one agent's pass) + its findings (cascade). */
  async deleteReview(workspaceId: string, reviewId: string): Promise<boolean> {
    return this.repo.deleteReview(workspaceId, reviewId);
  }

  /** In-flight runs for a PR (server-side source of truth, survives reload). */
  async activeRuns(workspaceId: string, prId: string) {
    return this.repo.activeRunsForPull(workspaceId, prId);
  }

  /** All runs for a PR (any status), newest first — the run history (incl. failures). */
  async listRuns(workspaceId: string, prId: string) {
    return this.repo.listRunsForPull(workspaceId, prId);
  }

  /** Delete one run from the history (+ its trace). */
  async deleteRun(workspaceId: string, runId: string): Promise<boolean> {
    return this.repo.deleteAgentRun(workspaceId, runId);
  }

  /**
   * Cancel an in-flight run. Signals a live runner to stop at its next
   * checkpoint AND marks the DB row cancelled + completes the bus immediately —
   * so cancel also works for ORPHANED runs (whose background process died on a
   * server restart) where signalling alone would do nothing.
   */
  async cancelRun(runId: string): Promise<void> {
    this.publish(runId, 'info', 'Cancellation requested — stopping…');
    this.container.runBus.cancel(runId);
    await this.repo.cancelRunIfRunning(runId);
    this.container.runBus.complete(runId);
  }

  /** Reap runs left 'running' by a previous (now-dead) process. Called on boot. */
  async reapStaleRuns(): Promise<number> {
    return this.repo.reapStaleRunningRuns();
  }

  /**
   * Run a review for each target agent. Each agent gets its own runId
   * (= agent_runs.id) created up-front so the SSE route can be subscribed
   * before/while the run progresses. A partial failure in one agent does not
   * abort the others.
   */
  async runReview(
    workspaceId: string,
    prId: string,
    targets: AgentRow[],
    logger?: Logger,
    opts: { multi?: boolean } = {},
  ): Promise<{
    runs: { run_id: string; agent_id: string; agent_name: string }[];
    reviews: ReviewDto[];
    multi_run_id?: string;
  }> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const repo = await this.repo.getRepo(pull.repoId);
    if (!repo) throw new NotFoundError('Repo not found');

    const multiRunId = opts.multi ? await this.repo.createMultiRun({ workspaceId, prId }) : null;

    // Create the agent_run rows up front so a runId is available IMMEDIATELY —
    // the client persists these in global state and subscribes to the SSE
    // stream. The actual (slow) review runs in the background below.
    const runs: { run_id: string; agent_id: string; agent_name: string }[] = [];
    const jobs: { agent: AgentRow; runId: string }[] = [];
    for (const agent of targets) {
      const runId = await this.repo.createAgentRun({
        workspaceId,
        agentId: agent.id,
        prId,
        provider: agent.provider,
        model: agent.model,
        agentName: agent.name,
        multiRunId,
      });
      runs.push({ run_id: runId, agent_id: agent.id, agent_name: agent.name });
      jobs.push({ agent, runId });
    }

    // Fire-and-forget: the HTTP response returns now with the runIds; reviews
    // are persisted as each agent finishes and the client refetches on SSE done.
    void this.executor.executeRuns(workspaceId, pull, repo, jobs, logger).catch((err) => {
      logger?.error({ prId, err: (err as Error).message }, 'review: background execution crashed');
    });

    return multiRunId ? { runs, reviews: [], multi_run_id: multiRunId } : { runs, reviews: [] };
  }

  private publish(runId: string, kind: RunEventKind, msg: string, data?: unknown) {
    return this.container.runBus.publish(runId, kind, msg, data);
  }

  // ===========================================================================
  // Finding actions
  // ===========================================================================

  async actOnFinding(
    workspaceId: string,
    findingId: string,
    action: FindingActionKind,
  ): Promise<{ finding: ReviewDtoFinding }> {
    return actOnFindingImpl(this.repo, workspaceId, findingId, action);
  }

  /** Learn: the finding becomes a draft memory record (idempotent per finding). */
  async learnFinding(
    workspaceId: string,
    userId: string,
    findingId: string,
  ): Promise<{ memory: MemoryRecord; created: boolean }> {
    return learnFinding(this.repo, workspaceId, userId, findingId);
  }

  // ===========================================================================
  // Reads
  // ===========================================================================

  async reviewsForPull(workspaceId: string, prId: string): Promise<ReviewDto[]> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const rows = await this.repo.reviewsForPull(prId);
    const names = new Map<string, string>();
    for (const { review } of rows) {
      if (review.agentId && !names.has(review.agentId)) {
        const a = await this.agents.getById(workspaceId, review.agentId);
        if (a) names.set(review.agentId, a.name);
      }
    }
    return rows.map(({ review, findings }) =>
      reviewToDto(review, findings, review.agentId ? names.get(review.agentId) : null),
    );
  }

  /** One multi-agent run: columns per agent, computed groups / takes / totals. 404 outside the workspace. */
  async getMultiRun(workspaceId: string, id: string): Promise<MultiAgentRun> {
    const header = await this.repo.getMultiRun(workspaceId, id);
    if (!header) throw new NotFoundError('Multi-agent run not found');
    const runs = await this.repo.runsOfMultiRun(id);
    const reviews = await this.repo.reviewsOfRuns(runs.map((r) => r.runId));
    const reviewByRun = new Map(reviews.map((r) => [r.review.runId, r]));
    const learned = await this.repo.learnedFindings(
      workspaceId,
      reviews.flatMap((r) => r.findings.map((f) => f.id)),
    );

    const columns = runs.map((run): AgentColumn => {
      const found = reviewByRun.get(run.runId);
      return {
        run_id: run.runId,
        agent_id: run.agentId,
        agent_name: run.agentName,
        provider: run.provider,
        model: run.model,
        status: toRunStatus(run.status),
        error: run.error,
        verdict: found?.review.verdict ?? null,
        score: found?.review.score ?? null,
        summary: found?.review.summary ?? null,
        duration_ms: run.durationMs,
        cost_usd: run.costUsd,
        tokens_in: run.tokensIn,
        tokens_out: run.tokensOut,
        findings: (found?.findings ?? []).map((f) => ({
          ...findingRowToDto(f),
          run_id: run.runId,
          agent_id: run.agentId,
          agent_name: run.agentName,
          learned_memory_id: learned.get(f.id) ?? null,
        })),
      };
    });

    return buildMultiRun(
      {
        id: header.id,
        pr_id: header.prId,
        pr_number: header.prNumber,
        pr_title: header.prTitle,
        ran_at: header.ranAt.toISOString(),
      },
      columns,
    );
  }

  /** Newest multi-agent run (of one PR when `prId` is given), or null when none exists. */
  async latestMultiRun(workspaceId: string, prId?: string): Promise<MultiAgentRun | null> {
    const id = await this.repo.latestMultiRunId(workspaceId, prId);
    return id ? this.getMultiRun(workspaceId, id) : null;
  }

  async getRunTrace(runId: string): Promise<RunTrace | undefined> {
    return this.repo.getRunTrace(runId);
  }
}

const RUN_STATUSES: readonly AgentColumn['status'][] = ['running', 'done', 'failed', 'cancelled'];

/** `agent_runs.status` is free text; anything outside the contract enum counts as failed. */
function toRunStatus(status: string | null): AgentColumn['status'] {
  return RUN_STATUSES.find((s) => s === status) ?? 'failed';
}
