import { SCOPE_DROP_REASON } from '@devdigest/reviewer-core';
import type { EvalCaseKind, EvalMetrics } from '@devdigest/shared';

/**
 * Pure, deterministic eval scoring (AC-20…AC-27): a function of the case
 * snapshot and the run's findings only. No I/O, no LLM, no clock.
 */

/** A case as frozen into the run snapshot (one expectation per case). */
export interface SnapshotCase {
  id: string;
  kind: EvalCaseKind;
  file: string;
  start_line: number;
  end_line: number;
}

export interface LineRange {
  file: string;
  start_line: number;
  end_line: number;
}

/** What one trial of the agent produced for one case. */
export interface CaseTrialInput {
  /** Findings that survived grounding. */
  grounded: LineRange[];
  /** Findings dropped by grounding / scope filter, with the drop reason. */
  dropped: { reason: string }[];
  /** The trial errored for this case: counted as failed, left out of every ratio. */
  errored?: boolean;
}

export interface CaseScore {
  caseId: string;
  /** must_find only; null for must_not_flag. */
  found: boolean | null;
  /** must_not_flag only; null for must_find. */
  violated: boolean | null;
  pass: boolean;
  /** Grounded findings of this case that overlap no expectation of the case. */
  unlabeled: number;
  /** Grounded findings returned for the case. */
  grounded: number;
}

export interface TrialScore {
  cases: CaseScore[];
  /** null = "n/a". */
  recall: number | null;
  precision: number | null;
  grounding: number | null;
  tracesPassed: number;
  tracesTotal: number;
  unlabeled: number;
  invalidCitations: number;
}

/** Strip a leading git `a/` / `b/` prefix so diff paths compare equal. */
function normalizePath(path: string): string {
  return path.replace(/^[ab]\//, '');
}

/** Same file and overlapping line ranges, bounds inclusive. */
export function overlaps(x: LineRange, y: LineRange): boolean {
  if (normalizePath(x.file) !== normalizePath(y.file)) return false;
  return x.start_line <= y.end_line && y.start_line <= x.end_line;
}

function ratio(num: number, den: number): number | null {
  return den === 0 ? null : num / den;
}

/** Score one trial. `perCase[i]` is the outcome for `cases[i]`. */
export function scoreTrial(cases: SnapshotCase[], perCase: CaseTrialInput[]): TrialScore {
  const scored: CaseScore[] = cases.map((c, i) => {
    const input = perCase[i] ?? { grounded: [], dropped: [] };
    if (input.errored) {
      // No findings were produced, so it is neither a miss nor a violation: failed, and excluded from recall/precision.
      return { caseId: c.id, found: null, violated: null, pass: false, unlabeled: 0, grounded: 0 };
    }
    const hits = input.grounded.filter((g) => overlaps(g, c));
    const isFind = c.kind === 'must_find';
    return {
      caseId: c.id,
      found: isFind ? hits.length > 0 : null,
      violated: isFind ? null : hits.length > 0,
      pass: isFind ? hits.length > 0 : hits.length === 0,
      unlabeled: input.grounded.length - hits.length,
      grounded: input.grounded.length,
    };
  });

  const mustFind = scored.filter((s) => s.found !== null);
  const matched = mustFind.filter((s) => s.found).length;
  const violated = scored.filter((s) => s.violated === true).length;

  const grounded = scored.reduce((n, s) => n + s.grounded, 0);
  // out_of_scope drops are not citation failures (D4) — excluded everywhere.
  const invalid = perCase.reduce(
    (n, p) => n + p.dropped.filter((d) => d.reason !== SCOPE_DROP_REASON).length,
    0,
  );

  return {
    cases: scored,
    recall: ratio(matched, mustFind.length),
    precision: ratio(matched, matched + violated),
    grounding: ratio(grounded, grounded + invalid),
    tracesPassed: scored.filter((s) => s.pass).length,
    tracesTotal: scored.length,
    unlabeled: scored.reduce((n, s) => n + s.unlabeled, 0),
    invalidCitations: invalid,
  };
}

function meanNonNull(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return null;
  return present.reduce((a, b) => a + b, 0) / present.length;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Average trials: ratios = mean of non-null values; counters = mean, 1 decimal. */
export function averageTrials(trials: TrialScore[]): EvalMetrics {
  const n = trials.length || 1;
  const mean = (pick: (t: TrialScore) => number) =>
    round1(trials.reduce((sum, t) => sum + pick(t), 0) / n);
  return {
    recall: meanNonNull(trials.map((t) => t.recall)),
    precision: meanNonNull(trials.map((t) => t.precision)),
    grounding_pass_rate: meanNonNull(trials.map((t) => t.grounding)),
    traces_passed: mean((t) => t.tracesPassed),
    traces_total: trials[0]?.tracesTotal ?? 0,
    unlabeled: mean((t) => t.unlabeled),
    invalid_citations: mean((t) => t.invalidCitations),
  };
}
