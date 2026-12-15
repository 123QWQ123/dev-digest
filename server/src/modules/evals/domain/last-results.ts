import type { EvalCaseLastResult } from '@devdigest/shared';

/** One stored per-trial result of a case (the fields the case list shows). */
export interface TrialResult {
  caseId: string;
  trial: number;
  pass: boolean;
  found: boolean | null;
  violated: boolean | null;
  gotFindings: number;
  noRepoContext: boolean;
  error: string | null;
}

/**
 * How each case did in one run: it passes only if it passed in every trial; the other fields come
 * from its last trial. Cases edited after the run started were not scored as they are now, so they
 * get no result.
 */
export function rollupLastResults(
  runId: string,
  rows: TrialResult[],
  editedCaseIds: ReadonlySet<string>,
  runStartedAt: Date,
): Map<string, EvalCaseLastResult> {
  const out = new Map<string, EvalCaseLastResult>();
  for (const r of [...rows].sort((a, b) => a.trial - b.trial)) {
    if (editedCaseIds.has(r.caseId)) continue;
    const prev = out.get(r.caseId);
    out.set(r.caseId, {
      source: 'run',
      run_id: runId,
      pass: r.pass && (prev?.pass ?? true),
      found: r.found,
      violated: r.violated,
      got_findings: r.gotFindings,
      no_repo_context: r.noRepoContext,
      error: r.error,
      duration_ms: null,
      cost_usd: null,
      started_at: runStartedAt.toISOString(),
    });
  }
  return out;
}

/** A last-result candidate: where it came from and when that run / check started. */
export interface LastResultCandidate {
  result: EvalCaseLastResult;
  startedAt: Date;
}

/**
 * The last result a case shows (S6/AC-52): the newer of its result in the latest done run and its
 * latest finished single-case check (later start wins; a tie goes to the check). A candidate that
 * started before the case was last edited measured an older case, so it is dropped — both dropped
 * means "never run".
 */
export function pickLastResult(
  fromRun: LastResultCandidate | null,
  fromCheck: LastResultCandidate | null,
  caseUpdatedAt: Date,
): EvalCaseLastResult | null {
  const fresh = (c: LastResultCandidate | null) =>
    c !== null && c.startedAt.getTime() >= caseUpdatedAt.getTime() ? c : null;
  const run = fresh(fromRun);
  const check = fresh(fromCheck);
  if (run && check) return check.startedAt.getTime() >= run.startedAt.getTime() ? check.result : run.result;
  return (check ?? run)?.result ?? null;
}
