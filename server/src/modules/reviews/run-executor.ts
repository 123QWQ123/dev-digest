import type { Container } from '../../platform/container.js';

/** The container members this code actually uses (explicit deps, not a service locator). */
export type RunExecutorDeps = Pick<Container, 'llm' | 'repoIntel' | 'runBus' | 'git' | 'tokenizer'>;
import type { Review, RunTrace, UnifiedDiff } from '@devdigest/shared';
import { reviewPullRequest, countBlockers } from '@devdigest/reviewer-core';
import { RunLogger } from '../../platform/run-logger.js';
import type { RepoRow } from '../../db/rows.js';
import type { AgentRow } from '../../db/rows.js';
import type { ReviewRepository, FindingRow, PullRow, ReviewRow } from './repository.js';
import { REVIEW_STRATEGY } from './constants.js';
import { promptTokens } from './helpers.js';
import { redactSecrets } from './redact.js';
import { ReviewContextBuilder, contextToReviewInput } from './context-builder.js';
import { loadDiff } from '../_shared/diff-loader.js';
import type { IntentOutcome, IntentService } from '../intent/index.js';
import type { ProjectContextResolver } from '../context/index.js';

/** Thrown by a run when the user cancels it mid-flight (between map files). */
export class RunCancelledError extends Error {
  constructor() {
    super('Run cancelled');
    this.name = 'RunCancelledError';
  }
}

/** Minimal structured logger (pino-compatible: (obj, msg)) for runtime logs. */
export type Logger = {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
  debug: (obj: unknown, msg?: string) => void;
};

// A reduced "Review per file" — same schema as Review (the model returns a small
// Review per file; we merge findings + take the worst verdict / mean score).
export type RunOutcome = {
  review: ReviewRow;
  findings: FindingRow[];
  grounding: string;
  raw: Review;
};

/**
 * Owns the background execution of queued agent runs (extracted from
 * ReviewService; behaviour unchanged). Loads the diff + intent once, then
 * map-reduces each agent, streaming events over the runBus and persisting each
 * review. Per-agent failures are isolated.
 */
export class ReviewRunExecutor {
  private contextBuilder: ReviewContextBuilder;

  constructor(
    private container: RunExecutorDeps,
    private repo: ReviewRepository,
    agents: Container['agentsRepo'],
    private intent: Pick<IntentService, 'getOrDerive'>,
    projectContext: ProjectContextResolver,
  ) {
    this.contextBuilder = new ReviewContextBuilder(container, agents, projectContext);
  }

  /**
   * Background execution of the queued agent runs (NOT awaited by the route).
   * Loads the diff + intent once, then map-reduces each agent, streaming events
   * over the runBus and persisting each review. Per-agent failures are isolated.
   */
  async executeRuns(
    workspaceId: string,
    pull: PullRow,
    repo: RepoRow,
    jobs: { agent: AgentRow; runId: string }[],
    logger?: Logger,
  ): Promise<void> {
    // ONE logger fanned out over every queued run: shared pre-work (diff +
    // intent) is streamed into each target agent's Live Log and persisted into
    // each run's trace. Per-agent work below narrows it to a single run.
    const runLog = new RunLogger(
      this.container.runBus,
      jobs.map((j) => j.runId),
      logger,
      { prId: pull.id },
    );

    // Pre-work failure (e.g. diff load) fails EVERY queued run. The error was
    // already emitted via runLog (fanned out → in each run's buffer); here we
    // mark the rows failed and persist the buffered log so it survives a reload.
    const failAll = async (msg: string) => {
      for (const { runId, agent } of jobs) {
        await this.repo
          .completeAgentRun(runId, {
            status: 'failed',
            durationMs: 0,
            tokensIn: 0,
            tokensOut: 0,
            costUsd: null,
            findingsCount: 0,
            grounding: '0/0 passed',
            error: msg,
          })
          .catch(() => undefined);
        await this.saveTrace(runId, this.traceFromBuffer(runId, pull, agent, '0/0 passed')).catch(() => undefined);
        this.container.runBus.complete(runId);
      }
    };

    let diff: UnifiedDiff;
    try {
      diff = await runLog.step('Loading PR diff', () => loadDiff(this.container, this.repo, pull, repo), {
        kind: 'tool',
      });
    } catch (err) {
      runLog.error(`Failed to load PR diff: ${(err as Error).message}`);
      await failAll(`Failed to load PR diff: ${(err as Error).message}`);
      return;
    }
    runLog.info(`Diff ready — ${diff.files.length} changed file(s); starting ${jobs.length} agent run(s)`);

    // M3 — derived PR intent (cached per head SHA). Never fatal: a classifier
    // failure is logged and the review continues without intent.
    const intent = await this.resolveIntent(workspaceId, pull, repo, diff, runLog);

    // Agents run concurrently; each job catches its own failure so one failed or
    // cancelled agent never stops a sibling.
    await Promise.all(
      jobs.map(async ({ agent, runId }) => {
        const agentStart = Date.now();
        logger?.info(
          { runId, agent: agent.name, provider: agent.provider, model: agent.model, prId: pull.id },
          `review: agent "${agent.name}" started (${agent.provider}/${agent.model})`,
        );
        try {
          const outcome = await this.runOneAgent(workspaceId, pull, repo, diff, intent, agent, runId, runLog);
          logger?.info(
            {
              runId,
              agent: agent.name,
              findings: outcome.findings.length,
              grounding: outcome.grounding,
              durationMs: Date.now() - agentStart,
            },
            `review: agent "${agent.name}" done — ${outcome.findings.length} finding(s)`,
          );
        } catch (err) {
          // runOneAgent already persisted the failure/cancel (status + error +
          // trace) and completed the bus; here we only log at the run level.
          const cancelled = err instanceof RunCancelledError;
          logger?.[cancelled ? 'info' : 'error'](
            { runId, agent: agent.name, err: (err as Error).message, durationMs: Date.now() - agentStart },
            `review: agent "${agent.name}" ${cancelled ? 'cancelled' : 'failed'}`,
          );
        }
      }),
    );
  }

  /** Execute a single agent's review against a PR, streaming progress. */
  private async runOneAgent(
    workspaceId: string,
    pull: PullRow,
    repo: RepoRow,
    diff: UnifiedDiff,
    intent: IntentOutcome | null,
    agent: AgentRow,
    runId: string,
    parentLog: RunLogger,
  ): Promise<RunOutcome> {
    const start = Date.now();
    // Narrow the fanned-out pre-work logger to THIS run; the shared diff/intent
    // events are already in this run's buffer, so the persisted trace below
    // (built from the buffer) includes them too.
    const runLog = parentLog.forRun(runId, { agent: agent.name });

    runLog.info(`Starting review with agent "${agent.name}" (${agent.provider}/${agent.model})`);

    try {
      // Provider, repo-intel digests, effective skills and project documents —
      // the same builder eval runs use, so both see identical context.
      const ctx = await this.contextBuilder.build({
        workspaceId,
        agent,
        diff,
        pull,
        log: runLog,
      });
      const { llm, skills, projectContext, task } = ctx;


      // ---- Engine: assemble → single-pass → grounding -----------------------
      // The pure review pipeline lives in @devdigest/reviewer-core (shared with
      // the CI runner). The service owns only I/O: repo-intel context resolution
      // above, and persistence + observability below.
      const outcome = await reviewPullRequest({
        systemPrompt: agent.systemPrompt,
        model: agent.model,
        diff,
        llm,
        // Per-agent review strategy (configured in the Agent editor); falls back
        // to the studio default. single-pass = whole diff in one call.
        strategy: agent.strategy ?? REVIEW_STRATEGY,
        // Callers digest, repo skeleton, skills and attached project documents (each omitted when empty).
        ...contextToReviewInput(ctx),
        // PR author's description/body — untrusted; assemblePrompt wraps +
        // truncates it. Omitted when the PR has no body.
        ...(pull.body ? { prDescription: pull.body } : {}),
        // Derived intent (untrusted, rendered after the description) + the safe scope filter.
        ...(intent
          ? {
              intent: {
                summary: intent.intent.intent,
                in_scope: intent.intent.in_scope,
                out_of_scope: intent.intent.out_of_scope,
                confidence: intent.intent.confidence,
              },
            }
          : {}),
        task,
        sessionId: `${repo.owner}/${repo.name}#${pull.number}:${agent.name}`,
        onEvent: (e) => runLog.event(e.kind, e.msg, e.data),
        checkCancelled: () => {
          if (this.container.runBus.isCancelled(runId)) throw new RunCancelledError();
        },
      });
      const { tokensIn, tokensOut, costUsd, grounding } = outcome;

      const keptFindings = outcome.review.findings;

      // ---- Persist review + findings ----------------------------------------
      const review = await this.repo.insertReview({
        workspaceId,
        prId: pull.id,
        agentId: agent.id,
        runId,
        kind: 'review',
        verdict: outcome.review.verdict,
        summary: outcome.review.summary,
        score: outcome.review.score,
        model: agent.model,
        outOfScopeDropped: outcome.outOfScopeDropped,
      });
      const findingRows = await this.repo.insertFindings(review.id, keptFindings);
      runLog.result(`Persisted review ${review.id} with ${findingRows.length} finding(s)`);

      // Mark the commit this review ran against so the PR list can tell
      // reviewed / needs-review (head moved) / stale apart.
      await this.repo.markReviewed(pull.id, pull.headSha);

      const durationMs = Date.now() - start;

      // Deterministic blocker count (severity ≥ the agent's gate) — the signal
      // the timeline colors on, NOT the model's self-reported verdict.
      const blockers = countBlockers(keptFindings, agent.ciFailOn);

      // ---- Observability: ONE run_traces document + agent_runs ---------------
      await this.repo.recordRunSkills(
        runId,
        skills.map((s) => ({ skillId: s.id, version: s.version ?? 0 })),
      );

      const trace: RunTrace = {
        config: {
          agent: agent.name,
          version: String(agent.version),
          provider: agent.provider,
          model: agent.model,
          pr: pull.number,
          source: 'local',
        },
        stats: {
          duration_ms: durationMs,
          tokens_in: tokensIn,
          tokens_out: tokensOut,
          cost_usd: costUsd,
          findings: findingRows.length,
          grounding,
        },
        prompt_assembly: {
          ...outcome.assembly,
          ...(projectContext.entries.length > 0 ? { project_context: projectContext.entries } : {}),
          skills_used: skills.map((s) => ({
            id: s.id,
            name: s.name,
            version: s.version ?? 0,
          })),
        },
        prompt_tokens: promptTokens(outcome.assembly, (text) =>
          this.container.tokenizer.count(text),
        ),
        // Refs + counts only — never the intent text or any source content.
        intent: intent
          ? {
              derived_at: intent.intent.derived_at,
              head_sha: intent.intent.head_sha,
              provider: intent.intent.provider,
              model: intent.intent.model,
              confidence: intent.intent.confidence,
              sources: intent.intent.sources.map((s) => ({ kind: s.kind, ref: s.ref, status: s.status })),
              cache: intent.cache,
            }
          : null,
        // Audit trail: findings removed by grounding and by the scope filter.
        dropped: outcome.dropped,
        tool_calls: outcome.chunks.map((c) => ({
          tool: 'review_file',
          args: c.label,
          meta: outcome.mode,
          ms: Math.round(durationMs / Math.max(outcome.chunks.length, 1)),
        })),
        raw_output: outcome.raw,
        memory_pulled: [],
        specs_read: projectContext.included.map((d) => d.path),
        // Persisted log = the run's FULL event buffer (incl. shared pre-work:
        // diff load + intent), not just events recorded inside this method.
        log: runLog.logFor(runId),
      };
      runLog.info('Run complete; trace persisted');
      await this.saveTrace(runId, trace);
      // Mark the run done only AFTER its trace exists: a reader that sees `done`
      // (client, tests) may fetch /runs/:id/trace at once and must not get a 404.
      await this.repo.completeAgentRun(runId, {
        status: 'done',
        durationMs,
        tokensIn,
        tokensOut,
        costUsd,
        findingsCount: findingRows.length,
        grounding,
        score: outcome.review.score,
        blockers,
        error: null,
      });
      this.container.runBus.complete(runId);

      return { review, findings: findingRows, grounding, raw: outcome.review };
    } catch (err) {
      // Failure/cancel: persist status + the error text + the log-so-far so the
      // run (and WHY it failed) is visible on the UI after a reload.
      const cancelled = err instanceof RunCancelledError;
      const status = cancelled ? 'cancelled' : 'failed';
      const msg = cancelled ? 'Cancelled by user' : (err as Error).message;
      runLog.error(cancelled ? 'Run cancelled by user' : `Run failed: ${msg}`);
      await this.repo
        .completeAgentRun(runId, {
          status,
          durationMs: Date.now() - start,
          tokensIn: 0,
          tokensOut: 0,
          costUsd: null,
          findingsCount: 0,
          grounding: '0/0 passed',
          error: msg,
        })
        .catch(() => undefined);
      await this.saveTrace(runId, this.traceFromBuffer(runId, pull, agent, '0/0 passed', Date.now() - start)).catch(
        () => undefined,
      );
      this.container.runBus.complete(runId);
      throw err;
    }
  }

  /**
   * Get the PR's intent (stored if fresh, else derived) and narrate it in the
   * Live Log. Failure → an info line (NOT `step`, which emits an error event)
   * and `null`: the review proceeds without intent.
   */
  private async resolveIntent(
    workspaceId: string,
    pull: PullRow,
    repo: RepoRow,
    diff: UnifiedDiff,
    runLog: RunLogger,
  ): Promise<IntentOutcome | null> {
    runLog.tool('Deriving intent…');
    try {
      const out = await this.intent.getOrDerive(workspaceId, pull, repo, diff);
      const total = Object.values(out.promptTokens).reduce((n, v) => n + v, 0);
      runLog.result(`Intent ready (confidence ${out.intent.confidence}, cache ${out.cache})`, {
        provider: out.intent.provider,
        model: out.intent.model,
        sources: out.intent.sources.map((s) => ({
          kind: s.kind,
          ref: s.ref,
          tokens: s.tokens,
          status: s.status,
        })),
        prompt_tokens: out.promptTokens,
        total_estimate: total,
        confidence: out.intent.confidence,
        cache: out.cache,
      });
      return out;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      runLog.info(`Intent unavailable — reviewing without intent: ${reason}`);
      return null;
    }
  }

  /**
   * Every trace write goes through here: the trace holds the prompt (with the PR diff) and the raw model output,
   * so known credential formats are redacted before it is stored (PDF L07 p.11: no secrets in telemetry).
   */
  private saveTrace(runId: string, trace: RunTrace): Promise<void> {
    return this.repo.saveRunTrace(runId, redactSecrets(trace));
  }

  /**
   * A minimal RunTrace whose `log` is the run's full SSE buffer — persisted on
   * failure/cancel (and pre-work failures) so the events (and WHY it failed)
   * survive a reload, not just the in-memory stream.
   */
  private traceFromBuffer(
    runId: string,
    pull: PullRow,
    agent: AgentRow,
    grounding: string,
    durationMs = 0,
  ): RunTrace {
    return {
      config: {
        agent: agent.name,
        version: String(agent.version),
        provider: agent.provider,
        model: agent.model,
        pr: pull.number,
        source: 'local',
      },
      stats: { duration_ms: durationMs, tokens_in: 0, tokens_out: 0, cost_usd: null, findings: 0, grounding },
      prompt_assembly: { system: agent.systemPrompt, skills: null, memory: null, specs: null, user: '' },
      tool_calls: [],
      raw_output: '',
      memory_pulled: [],
      specs_read: [],
      log: this.container.runBus.buffer(runId).map((e) => ({ t: e.t, kind: e.kind, msg: e.msg })),
    };
  }
}
