import type { Finding, PrIntent, ReviewStrategy } from '@devdigest/shared';
import { parseUnifiedDiff, reviewPullRequest } from '@devdigest/reviewer-core';
import type { BuildContextInput, ReviewContext } from '../reviews/index.js';
import { contextToReviewInput } from '../reviews/index.js';
import { averageTrials, scoreTrial, type CaseTrialInput } from './domain/scoring.js';
import {
  EVAL_RUN_DEADLINE_MS,
  MSG_AGENT_DELETED,
  MSG_DEADLINE,
} from './constants.js';
import { readableReason, runFailureReason } from './helpers.js';
import type {
  CasePull,
  EvalRunExecutorPort,
  EvalsStore,
  ExecutionRun,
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

/** A condition that ends the whole run as `failed` with a user-readable reason. */
class RunAborted extends Error {}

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
    const agent = {
      id: run.agentId ?? '',
      provider: run.config.provider as 'openai' | 'anthropic' | 'openrouter',
      repoIntel: run.config.repo_intel,
    };

    const pulls = new Map<string, CasePull | undefined>();
    const intents = new Map<string, PrIntent | null>();
    const contexts = new Map<string, ReviewContext>();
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
        if ((await this.store.agentIdOfRun(run.id)) === null) throw new RunAborted(MSG_AGENT_DELETED);
        attempts += 1;
        try {
          const diff = parseUnifiedDiff(c.diff);
          const pull = await this.pullFor(run.workspaceId, c, pulls);
          const intent = await this.intentFor(run.workspaceId, c, intents);
          let ctx = contexts.get(c.id);
          if (!ctx) {
            ctx = await withinDeadline(this.contexts.build({
              workspaceId: run.workspaceId,
              agent,
              diff,
              ...(pull ? { pull } : {}),
              skills: run.config.skills,
              log: SILENT_LOG,
            }));
            contexts.set(c.id, ctx);
          }
          const outcome = await withinDeadline(reviewPullRequest({
            systemPrompt: run.config.system_prompt,
            model: run.config.model,
            diff,
            llm: ctx.llm,
            strategy: run.config.strategy as ReviewStrategy,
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
            sessionId: `eval:${run.id}`,
            checkCancelled: checkDeadline,
          }));
          const grounded = outcome.review.findings as Finding[];
          const dropped = outcome.dropped.map((d) => ({ title: d.finding.title, reason: d.reason }));
          if (outcome.costUsd != null) costUsd = (costUsd ?? 0) + outcome.costUsd;
          perCase.push({ grounded, dropped });
          results.push(rowFor(c, trial, grounded, dropped, !ctx.repoContext, null));
        } catch (err) {
          if (err instanceof RunAborted) throw err;
          errored += 1;
          // Stored and shown in the UI: our own messages pass, provider text never does (AC-16).
          const reason = runFailureReason(err);
          firstError ??= reason;
          perCase.push({ grounded: [], dropped: [], errored: true });
          results.push(rowFor(c, trial, [], [], !contexts.get(c.id)?.repoContext, reason));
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
