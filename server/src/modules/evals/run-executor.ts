import type { Finding, PrIntent } from '@devdigest/shared';
import { parseUnifiedDiff, reviewPullRequest } from '@devdigest/reviewer-core';
import type { BuildContextInput, ReviewContext } from '../reviews/index.js';
import { contextToReviewInput } from '../reviews/index.js';
import type { EvalConfigSnapshot } from '@devdigest/shared';
import { checkOutcome } from './domain/case-check.js';
import { averageTrials, scoreTrial, type CaseTrialInput } from './domain/scoring.js';
import {
  EVAL_RUN_DEADLINE_MS,
  MSG_AGENT_DELETED,
  MSG_DEADLINE,
  MSG_HOST_DELETED,
  MSG_SKILL_DELETED,
} from './constants.js';
import { readableReason, runFailureReason } from './helpers.js';
import type {
  CasePull,
  EvalRunExecutorPort,
  EvalsStore,
  ExecutionCheck,
  ExecutionRun,
  RunOwnersState,
  RunResultRow,
  SnapshotCaseFull,
} from './ports.js';

/** What the executor needs from the review-context builder (satisfied by `ReviewContextBuilder`). */
export interface EvalContextBuilder {
  build(input: BuildContextInput): Promise<ReviewContext>;
}

/** Stored (never derived) PR intent, as the reviews pipeline reads it. */
export interface EvalIntentSource {
  get(workspaceId: string, prId: string): Promise<PrIntent | null>;
}

export interface EvalExecutorLogger {
  info: (obj: object, msg: string) => void;
  error: (obj: object, msg: string) => void;
}

/** What `reviewCase` needs besides the case: config, deadline helpers and per-run lookup caches. */
interface CaseReviewEnv {
  workspaceId: string;
  config: EvalConfigSnapshot;
  agent: BuildContextInput['agent'];
  sessionId: string;
  checkDeadline: () => void;
  withinDeadline: <T>(p: Promise<T>) => Promise<T>;
  pulls: Map<string, CasePull | undefined>;
  intents: Map<string, PrIntent | null>;
  contexts: Map<string, ReviewContext>;
}

interface ReviewedCase {
  grounded: Finding[];
  dropped: { title: string; reason: string }[];
  costUsd: number | null;
  noRepoContext: boolean;
}

/** A condition that ends the whole run as `failed` with a user-readable reason. */
class RunAborted extends Error {}

/** The fixed failure reason of a run whose owner (agent, skill or host agent) is gone. */
function goneReason(state: Extract<RunOwnersState, { ok: false }>): string {
  if (state.reason === 'skill') return MSG_SKILL_DELETED;
  return state.reason === 'host' ? MSG_HOST_DELETED : MSG_AGENT_DELETED;
}

const SILENT_LOG = {
  info: () => {},
  step: <T>(_label: string, fn: () => Promise<T>) => fn(),
};

/**
 * Runs one stored eval run in the background: for every trial × case it builds the
 * review context (same builder as real reviews), calls `reviewPullRequest` on the case's
 * frozen diff, then scores deterministically (AC-27: scoring runs after all model calls and
 * imports nothing from LLM code). Works only from the run's snapshot — later edits to the
 * cases or the agent never change a running run (AC-12).
 */
export class EvalRunExecutor implements EvalRunExecutorPort {
  constructor(
    private store: EvalsStore,
    private contexts: EvalContextBuilder,
    private intents: EvalIntentSource,
    private log: EvalExecutorLogger,
    private now: () => number = Date.now,
  ) {}

  /** Never throws: every outcome is persisted on the run row. */
  async execute(runId: string): Promise<void> {
    try {
      const run = await this.store.getExecutionRun(runId);
      if (!run || run.status !== 'running') return;
      await this.run(run);
    } catch (err) {
      const reason = err instanceof RunAborted ? err.message : 'Run failed unexpectedly';
      if (!(err instanceof RunAborted)) this.log.error({ runId, err: readableReason(err) }, 'eval run crashed');
      await this.store.failRun(runId, reason).catch(() => undefined);
    }
  }

  private async run(run: ExecutionRun): Promise<void> {
    const startedAt = this.now();
    const checkDeadline = () => {
      if (this.now() - startedAt > EVAL_RUN_DEADLINE_MS) throw new RunAborted(MSG_DEADLINE);
    };
    // A hung call never returns to checkDeadline, so every awaited model step also races the time
    // left: the run fails on time and the per-agent "running" lock is released (no restart needed).
    const withinDeadline = <T>(p: Promise<T>): Promise<T> =>
      raceDeadline(p, EVAL_RUN_DEADLINE_MS - (this.now() - startedAt));
    // The context builder's agent is the run's agent, or the HOST agent of a skill run (S7/AC-8).
    const contextAgentId = run.ownerKind === 'skill' ? run.hostAgentId : run.agentId;
    if (run.ownerKind === 'skill' && run.skillId === null) throw new RunAborted(MSG_SKILL_DELETED);
    if (contextAgentId === null) throw new RunAborted(run.ownerKind === 'skill' ? MSG_HOST_DELETED : MSG_AGENT_DELETED);
    const env: CaseReviewEnv = {
      workspaceId: run.workspaceId,
      config: run.config,
      agent: { id: contextAgentId, provider: run.config.provider, repoIntel: run.config.repo_intel },
      sessionId: `eval:${run.id}`,
      checkDeadline,
      withinDeadline,
      pulls: new Map(),
      intents: new Map(),
      contexts: new Map(),
    };
    const perTrial: CaseTrialInput[][] = [];
    const results: RunResultRow[] = [];
    let costUsd: number | null = null;
    let firstError: string | null = null;
    let attempts = 0;
    let errored = 0;

    for (let trial = 1; trial <= run.trials; trial++) {
      const perCase: CaseTrialInput[] = [];
      for (const c of run.cases) {
        checkDeadline();
        const owners = await this.store.runOwnersAlive(run.id);
        if (!owners.ok) throw new RunAborted(goneReason(owners));
        attempts += 1;
        try {
          const reviewed = await this.reviewCase(env, c);
          if (reviewed.costUsd != null) costUsd = (costUsd ?? 0) + reviewed.costUsd;
          perCase.push({ grounded: reviewed.grounded, dropped: reviewed.dropped });
          results.push(rowFor(c, trial, reviewed.grounded, reviewed.dropped, reviewed.noRepoContext, null));
        } catch (err) {
          if (err instanceof RunAborted) throw err;
          errored += 1;
          // Stored and shown in the UI: our own messages pass, provider text never does (AC-16).
          const reason = runFailureReason(err);
          firstError ??= reason;
          perCase.push({ grounded: [], dropped: [], errored: true });
          results.push(rowFor(c, trial, [], [], !env.contexts.get(c.id)?.repoContext, reason));
        }
      }
      perTrial.push(perCase);
    }

    if (attempts > 0 && errored === attempts) {
      throw new RunAborted(`Every case failed: ${firstError ?? 'unknown error'}`);
    }

    // Scoring is pure: only now, after every model call, are the numbers computed.
    const scoringCases = run.cases.map(toScoringCase);
    const trialScores = perTrial.map((perCase) => scoreTrial(scoringCases, perCase));
    const metrics = averageTrials(trialScores);
    // Fold the per-trial scoring verdict into the stored rows; an errored case-trial is never a pass.
    const scored = results.map((r) => {
      if (r.error) return r;
      const s = trialScores[r.trial - 1]?.cases.find((x) => x.caseId === r.caseId);
      return s ? { ...r, pass: s.pass, found: s.found, violated: s.violated } : r;
    });
    await this.store.completeRun(run.id, { metrics, costUsd, results: scored });
  }

  /**
   * Single-case check (SPEC-06 section G): one trial of one frozen case with the check's frozen
   * config. Never throws; every outcome — including the fixed failure reason — is persisted.
   */
  async executeCheck(checkId: string): Promise<void> {
    const startedAt = this.now();
    try {
      const check = await this.store.getExecutionCheck(checkId);
      if (!check || check.status !== 'running') return;
      await this.check(check, startedAt);
    } catch (err) {
      const reason = err instanceof RunAborted ? err.message : 'Case run failed unexpectedly';
      if (!(err instanceof RunAborted)) this.log.error({ checkId, err: readableReason(err) }, 'eval case check crashed');
      await this.store.failCheck(checkId, reason, this.now() - startedAt).catch(() => undefined);
    }
  }

  private async check(check: ExecutionCheck, startedAt: number): Promise<void> {
    const checkDeadline = () => {
      if (this.now() - startedAt > EVAL_RUN_DEADLINE_MS) throw new RunAborted(MSG_DEADLINE);
    };
    const withinDeadline = <T>(p: Promise<T>): Promise<T> =>
      raceDeadline(p, EVAL_RUN_DEADLINE_MS - (this.now() - startedAt));
    if (check.agentId === null) throw new RunAborted(MSG_AGENT_DELETED);
    const env: CaseReviewEnv = {
      workspaceId: check.workspaceId,
      config: check.config,
      agent: { id: check.agentId, provider: check.config.provider, repoIntel: check.config.repo_intel },
      sessionId: `eval-check:${check.id}`,
      checkDeadline,
      withinDeadline,
      pulls: new Map(),
      intents: new Map(),
      contexts: new Map(),
    };
    if (!(await this.store.checkAgentAlive(check.id))) throw new RunAborted(MSG_AGENT_DELETED);
    let reviewed: ReviewedCase;
    try {
      reviewed = await this.reviewCase(env, check.case);
    } catch (err) {
      if (err instanceof RunAborted) throw err;
      // Stored and shown: our own messages pass, provider text never does (S6/AC-54).
      throw new RunAborted(runFailureReason(err));
    }
    if (!(await this.store.checkAgentAlive(check.id))) throw new RunAborted(MSG_AGENT_DELETED);
    const outcome = checkOutcome(
      toScoringCase(check.case),
      { grounded: reviewed.grounded, dropped: reviewed.dropped },
      reviewed.noRepoContext,
      this.now() - startedAt,
      reviewed.costUsd,
    );
    await this.store.completeCheck(check.id, {
      ...outcome,
      actualFindings: reviewed.grounded,
      dropped: reviewed.dropped,
    });
  }

  /** One model review of one frozen case — shared by full runs and single-case checks. */
  private async reviewCase(env: CaseReviewEnv, c: SnapshotCaseFull): Promise<ReviewedCase> {
    const diff = parseUnifiedDiff(c.diff);
    const pull = await this.pullFor(env.workspaceId, c, env.pulls);
    const intent = await this.intentFor(env.workspaceId, c, env.intents);
    let ctx = env.contexts.get(c.id);
    if (!ctx) {
      ctx = await env.withinDeadline(this.contexts.build({
        workspaceId: env.workspaceId,
        agent: env.agent,
        diff,
        ...(pull ? { pull } : {}),
        skills: env.config.skills,
        log: SILENT_LOG,
      }));
      env.contexts.set(c.id, ctx);
    }
    const outcome = await env.withinDeadline(reviewPullRequest({
      systemPrompt: env.config.system_prompt,
      model: env.config.model,
      diff,
      llm: ctx.llm,
      strategy: env.config.strategy,
      ...contextToReviewInput(ctx),
      // Same untrusted PR description + stored intent a real review gets (AC-14).
      ...(pull?.body ? { prDescription: pull.body } : {}),
      ...(intent
        ? {
            intent: {
              summary: intent.intent,
              in_scope: intent.in_scope,
              out_of_scope: intent.out_of_scope,
              confidence: intent.confidence,
            },
          }
        : {}),
      task: ctx.task,
      sessionId: env.sessionId,
      checkCancelled: env.checkDeadline,
    }));
    return {
      grounded: outcome.review.findings as Finding[],
      dropped: outcome.dropped.map((d) => ({ title: d.finding.title, reason: d.reason })),
      costUsd: outcome.costUsd ?? null,
      noRepoContext: !ctx.repoContext,
    };
  }

  /** Stored intent only (never derives); a lookup failure just means no intent, like a real review. */
  private async intentFor(
    workspaceId: string,
    c: SnapshotCaseFull,
    cache: Map<string, PrIntent | null>,
  ): Promise<PrIntent | null> {
    if (!c.pr_id) return null;
    if (!cache.has(c.pr_id)) cache.set(c.pr_id, await this.intents.get(workspaceId, c.pr_id).catch(() => null));
    return cache.get(c.pr_id) ?? null;
  }

  private async pullFor(
    workspaceId: string,
    c: SnapshotCaseFull,
    cache: Map<string, CasePull | undefined>,
  ): Promise<CasePull | undefined> {
    if (!c.pr_id) return undefined;
    if (!cache.has(c.pr_id)) cache.set(c.pr_id, await this.store.getPull(workspaceId, c.pr_id));
    return cache.get(c.pr_id);
  }
}

/** Resolves/rejects with `p`, or rejects with the deadline once `msLeft` elapses (the late result is dropped). */
function raceDeadline<T>(p: Promise<T>, msLeft: number): Promise<T> {
  if (msLeft <= 0) return Promise.reject(new RunAborted(MSG_DEADLINE));
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new RunAborted(MSG_DEADLINE)), msLeft);
    p.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

const toScoringCase = (c: SnapshotCaseFull) => ({
  id: c.id,
  kind: c.kind,
  file: c.file,
  start_line: c.start_line,
  end_line: c.end_line,
});

function rowFor(
  c: SnapshotCaseFull,
  trial: number,
  grounded: Finding[],
  dropped: { title: string; reason: string }[],
  noRepoContext: boolean,
  error: string | null,
): RunResultRow {
  // pass / found / violated are filled from the trial score once all trials are scored.
  return {
    caseId: c.id,
    trial,
    pass: false,
    found: null,
    violated: null,
    actualFindings: grounded,
    dropped,
    noRepoContext,
    error,
  };
}
