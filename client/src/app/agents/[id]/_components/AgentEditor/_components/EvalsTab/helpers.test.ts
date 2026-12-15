import { describe, it, expect } from "vitest";
import type { EvalCaseRecord } from "@devdigest/shared";
import { caseState, expectedFindings, hasRunning, passingCount, severityCategory } from "./helpers";

const c = (over: Partial<EvalCaseRecord>): EvalCaseRecord =>
  ({ status: "confirmed", kind: "must_find", severity: null, category: null, last_result: null, ...over }) as EvalCaseRecord;
const result = (pass: boolean) => ({ source: "run" as const, duration_ms: null, cost_usd: null, started_at: "2026-12-10T10:00:00Z", run_id: "r", pass, found: pass, violated: null, got_findings: 1, no_repo_context: false, error: null });

describe("evals tab helpers", () => {
  it("derives the case state", () => {
    expect(caseState(c({ status: "draft" }))).toBe("draft");
    expect(caseState(c({}))).toBe("never");
    expect(caseState(c({ last_result: result(true) }))).toBe("pass");
    expect(caseState(c({ last_result: result(false) }))).toBe("fail");
  });
  it("counts only confirmed cases as passing / total", () => {
    const cases = [c({ last_result: result(true) }), c({ last_result: result(false) }), c({ status: "draft" })];
    expect(passingCount(cases)).toEqual({ passed: 1, total: 2 });
  });
  it("expected findings, running flag and severity label", () => {
    expect(expectedFindings("must_find")).toBe(1);
    expect(expectedFindings("must_not_flag")).toBe(0);
    expect(hasRunning(undefined)).toBe(false);
    expect(hasRunning([{ status: "running" } as never])).toBe(true);
    expect(severityCategory({ severity: "CRITICAL", category: "security" })).toBe("CRITICAL · security");
    expect(severityCategory({ severity: null, category: null })).toBeNull();
  });
});
