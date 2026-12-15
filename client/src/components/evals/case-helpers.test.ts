import { describe, it, expect } from "vitest";
import type { EvalCaseRecord } from "@devdigest/shared";
import { caseCheckLine, caseState, expectedFindings, hasRunning, passingCount, severityCategory } from "./case-helpers";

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

  it("S6/AC-51: a check result carries duration with one decimal and the cost; no cost reads as a dash", () => {
    const check = { ...result(true), source: "check" as const, run_id: null, duration_ms: 1800, cost_usd: 0.0213 };
    // Expected: passed, expected 1 for must_find, got 1, "1.8s", USD cost.
    expect(caseCheckLine(check, "must_find")).toEqual({ status: "passed", expected: 1, got: 1, duration: "1.8s", cost: "$0.021" });
    // Expected: the provider reported no cost -> "—", a failed must_not_flag expects 0.
    expect(caseCheckLine({ ...check, pass: false, cost_usd: null }, "must_not_flag")).toEqual({ status: "failed", expected: 0, got: 1, duration: "1.8s", cost: "—" });
  });
  it("S6/AC-51: a result rolled up from a full run has no duration and no cost", () => {
    // Expected: per-case duration and cost exist only for single-case runs.
    expect(caseCheckLine(result(true), "must_find")).toEqual({ status: "passed", expected: 1, got: 1, duration: null, cost: null });
  });
});
