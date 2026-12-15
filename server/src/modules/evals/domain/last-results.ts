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
): Map<string, EvalCaseLastResult> {
  const out = new Map<string, EvalCaseLastResult>();
  for (const r of [...rows].sort((a, b) => a.trial - b.trial)) {
    if (editedCaseIds.has(r.caseId)) continue;
    const prev = out.get(r.caseId);
    out.set(r.caseId, {
      run_id: runId,
      pass: r.pass && (prev?.pass ?? true),
      found: r.found,
      violated: r.violated,
      got_findings: r.gotFindings,
      no_repo_context: r.noRepoContext,
      error: r.error,
    });
  }
  return out;
}
