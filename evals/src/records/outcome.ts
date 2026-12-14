import type { Verdict } from "../scoring/llm-judge.js";

export interface OutcomeInput {
  /** The session's own error flag (Result.isError). */
  isError: boolean;
  /** The case's assertion result, when the runner knows it (workflow cases). Wins over everything else. */
  passed?: boolean;
  /** Grounding gate share (1 = every pattern found). */
  grounded?: number;
  /** True when the case has practices, i.e. a judge verdict was required. */
  expectVerdict?: boolean;
  verdict?: Verdict;
  threshold?: number;
}

/**
 * Did the case pass, as stored in records.jsonl (read by repeat, delta and benchmark)? Never
 * "the session did not error" when there was something stricter to judge by: an assertion result,
 * a failed grounding gate, or a judge that was required but gave no verdict.
 */
export function recordOutcome(o: OutcomeInput): boolean {
  if (o.passed !== undefined) return o.passed;
  if (o.grounded !== undefined && o.grounded < 1) return false;
  if (o.verdict && o.threshold !== undefined) return o.verdict.score >= o.threshold;
  if (o.expectVerdict) return false;
  return !o.isError;
}
