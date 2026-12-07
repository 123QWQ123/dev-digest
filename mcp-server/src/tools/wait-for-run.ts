import type { RunSummary } from '../contracts/api.js';
import { NEXT_STEP, ToolError } from '../domain/errors.js';
import type { Clock, DevDigestApi } from '../domain/ports.js';
import { sanitize } from '../domain/text.js';
import type { ProgressUpdate } from './types.js';

export const MAX_POLL_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 500;
const KEY_PROBLEM = /api[ _-]?key|llm_key_missing|key (is )?(missing|not set|invalid)/i;

export interface WaitOptions {
  waitMs: number;
  pollMs: number;
  clock: Clock;
  signal?: AbortSignal | undefined;
  notify?: ((update: ProgressUpdate) => Promise<void> | void) | undefined;
}

export type WaitResult =
  | { kind: 'done'; run: RunSummary }
  | { kind: 'timeout'; run: RunSummary }
  | { kind: 'aborted'; run: RunSummary | null };

/** failed / cancelled runs become tool errors; anything else is not an error. */
export function assertRunNotFailed(run: Pick<RunSummary, 'status' | 'error'>): void {
  if (run.status === 'failed') {
    const reason = run.error ? sanitize(run.error, 300) : 'no error message recorded';
    const keyProblem = run.error !== null && KEY_PROBLEM.test(run.error);
    throw new ToolError(
      'run_failed',
      `The DevDigest review run failed: ${reason}`,
      keyProblem
        ? 'Set the provider API key in DevDigest Settings, then call run_agent_on_pr again'
        : 'Open the run in the DevDigest studio to see why, or call run_agent_on_pr again',
    );
  }
  if (run.status === 'cancelled') {
    throw new ToolError('run_cancelled', 'The DevDigest review run was cancelled', 'Call run_agent_on_pr again if you still need the review');
  }
}

async function fetchRuns(api: DevDigestApi, prId: string, clock: Clock, signal?: AbortSignal): Promise<RunSummary[]> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt++) {
    try {
      return await api.listRuns(prId);
    } catch (err) {
      if (!(err instanceof ToolError) || !err.retryable) throw err;
      lastError = err;
      if (attempt < MAX_POLL_ATTEMPTS) await clock.sleep(RETRY_BACKOFF_MS * attempt, signal);
    }
  }
  if (!(lastError instanceof ToolError)) throw lastError;
  throw new ToolError(
    lastError.code,
    `${lastError.message} while waiting for the run (the review may still be running)`,
    'Call get_findings with repo, pr and this run_id in ~1 minute',
  );
}

/**
 * Poll GET /pulls/:id/runs until the run is done, failed, cancelled, vanished,
 * the wait budget is spent, or the caller aborts (abort stops waiting only).
 */
export async function waitForRun(
  api: DevDigestApi,
  prId: string,
  runId: string,
  opts: WaitOptions,
): Promise<WaitResult> {
  const { clock, signal } = opts;
  const startedAt = clock.now();
  const deadline = startedAt + opts.waitMs;
  let last: RunSummary | null = null;

  for (;;) {
    if (signal?.aborted) return { kind: 'aborted', run: last };

    const runs = await fetchRuns(api, prId, clock, signal);
    const run = runs.find((r) => r.run_id === runId);
    if (!run) {
      throw new ToolError('run_vanished', 'The review run disappeared from the PR run list', NEXT_STEP.runAgain);
    }
    last = run;
    if (run.status === 'done') return { kind: 'done', run };
    assertRunNotFailed(run);

    const elapsed = clock.now() - startedAt;
    if (clock.now() >= deadline) return { kind: 'timeout', run };

    if (opts.notify) {
      await opts.notify({
        progress: Math.round(elapsed / 1000),
        total: Math.round(opts.waitMs / 1000),
        message: `Review running (${Math.round(elapsed / 1000)}s)`,
      });
    }
    await clock.sleep(Math.min(opts.pollMs, Math.max(0, deadline - clock.now())), signal);
  }
}
