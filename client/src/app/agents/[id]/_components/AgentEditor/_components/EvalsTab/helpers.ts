import type { EvalCaseKind, EvalCaseRecord, EvalRunSummary } from "@devdigest/shared";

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
