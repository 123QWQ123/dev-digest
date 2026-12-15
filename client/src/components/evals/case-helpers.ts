import type { EvalCaseKind, EvalCaseLastResult, EvalCaseRecord, EvalRunSummary } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost/helpers";

export type CaseState = "draft" | "never" | "pass" | "fail";

export function caseState(c: EvalCaseRecord): CaseState {
  if (c.status === "draft") return "draft";
  if (!c.last_result) return "never";
  return c.last_result.pass ? "pass" : "fail";
}

/** must_find expects one grounded finding on the range, must_not_flag none. */
export function expectedFindings(kind: EvalCaseKind): number {
  return kind === "must_find" ? 1 : 0;
}

/** Drafts are excluded from runs, so only confirmed cases count toward passed / total. */
export function passingCount(cases: readonly EvalCaseRecord[]): { passed: number; total: number } {
  const confirmed = cases.filter((c) => c.status === "confirmed");
  return { passed: confirmed.filter((c) => c.last_result?.pass).length, total: confirmed.length };
}

export const hasRunning = (runs: readonly EvalRunSummary[] | undefined): boolean =>
  !!runs?.some((r) => r.status === "running");

/** `severity · category`, whichever exist; null when neither. */
export function severityCategory(c: Pick<EvalCaseRecord, "severity" | "category">): string | null {
  return [c.severity, c.category].filter(Boolean).join(" · ") || null;
}

export interface CaseCheckLine {
  status: "passed" | "failed";
  expected: number;
  got: number;
  /** Seconds with one decimal ("1.8s"); null for a result rolled up from a full run (no per-case timing). */
  duration: string | null;
  /** USD, "—" when the provider reported none; null for a full-run result. */
  cost: string | null;
}

/** Parts of "Last run passed · expected N finding(s), got M · 1.8s · $0.021" (S6/AC-51). */
export function caseCheckLine(last: EvalCaseLastResult, kind: EvalCaseKind): CaseCheckLine {
  const isCheck = last.source === "check";
  return {
    status: last.pass ? "passed" : "failed",
    expected: expectedFindings(kind),
    got: last.got_findings,
    duration: isCheck && last.duration_ms != null ? `${(last.duration_ms / 1000).toFixed(1)}s` : null,
    cost: isCheck ? formatCost(last.cost_usd) : null,
  };
}
