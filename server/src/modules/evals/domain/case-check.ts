import type { EvalCaseLastResult } from '@devdigest/shared';
import { scoreTrial, type CaseTrialInput, type SnapshotCase } from './scoring.js';

/** What a finished single-case check stores (before it becomes a row). */
export interface CheckOutcome {
  pass: boolean;
  found: boolean | null;
  violated: boolean | null;
  gotFindings: number;
  noRepoContext: boolean;
  costUsd: number | null;
  durationMs: number;
}

/** Score the one trial of a check with the same pure rules as a full run (S6/AC-20, AC-21). */
export function checkOutcome(
  snapshotCase: SnapshotCase,
  perCase: CaseTrialInput,
  noRepoContext: boolean,
  durationMs: number,
  costUsd: number | null,
): CheckOutcome {
  const score = scoreTrial([snapshotCase], [perCase]).cases[0];
  return {
    pass: score?.pass ?? false,
    found: score?.found ?? null,
    violated: score?.violated ?? null,
    gotFindings: perCase.grounded.length,
    noRepoContext,
    costUsd,
    durationMs,
  };
}

/** A stored finished check, as the repository reads it. */
export interface FinishedCheck {
  status: 'done' | 'failed';
  startedAt: Date;
  pass: boolean | null;
  found: boolean | null;
  violated: boolean | null;
  gotFindings: number | null;
  noRepoContext: boolean;
  error: string | null;
  costUsd: number | null;
  durationMs: number | null;
}

/** A failed check: never passed, nothing found, only the fixed reason (S6/AC-54). */
export function failedCheck(reason: string, startedAt: Date, durationMs: number | null): EvalCaseLastResult {
  return {
    source: 'check',
    run_id: null,
    pass: false,
    found: null,
    violated: null,
    got_findings: 0,
    no_repo_context: false,
    error: reason,
    duration_ms: durationMs,
    cost_usd: null,
    started_at: startedAt.toISOString(),
  };
}

/** The case's last-result shape of a finished check row. */
export function lastResultOfCheck(c: FinishedCheck): EvalCaseLastResult {
  if (c.status === 'failed') return failedCheck(c.error ?? 'The case run failed', c.startedAt, c.durationMs);
  return {
    source: 'check',
    run_id: null,
    pass: c.pass ?? false,
    found: c.found,
    violated: c.violated,
    got_findings: c.gotFindings ?? 0,
    no_repo_context: c.noRepoContext,
    error: null,
    duration_ms: c.durationMs,
    cost_usd: c.costUsd,
    started_at: c.startedAt.toISOString(),
  };
}
