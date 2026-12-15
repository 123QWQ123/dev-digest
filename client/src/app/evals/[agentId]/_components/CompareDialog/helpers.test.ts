import { describe, it, expect } from "vitest";
import type { EvalCompare } from "@devdigest/shared";
import { evalRun } from "@/components/evals/test-utils";
import { ApiError } from "@/lib/api-error";
import { comparisonRows, errorText, lineDiff } from "./helpers";

describe("lineDiff", () => {
  it("marks removed and added lines and keeps common ones in order", () => {
    expect(lineDiff("a\nb\nc", "a\nx\nc")).toEqual([
      { type: "same", text: "a" },
      { type: "del", text: "b" },
      { type: "add", text: "x" },
      { type: "same", text: "c" },
    ]);
  });
  it("identical input has only same lines; empty side is all add/del", () => {
    expect(lineDiff("a", "a")).toEqual([{ type: "same", text: "a" }]);
    expect(lineDiff("", "a")).toEqual([{ type: "add", text: "a" }]);
    expect(lineDiff("a", "")).toEqual([{ type: "del", text: "a" }]);
  });
});

describe("comparisonRows", () => {
  it("AC-37: one row per metric with run a, run b and the signed delta b − a", () => {
    const metrics = (recall: number) => ({ recall, precision: 1, grounding_pass_rate: 1, traces_passed: 1, traces_total: 1, unlabeled: 0, invalid_citations: 0 });
    const data: EvalCompare = {
      a: { ...evalRun({ id: "a", cost_usd: 0.5 }), metrics: metrics(0.5), config: null, results: [] },
      b: { ...evalRun({ id: "b", cost_usd: 0.25 }), metrics: metrics(0.75), config: null, results: [] },
      deltas: { recall: 0.25, precision: 0, grounding_pass_rate: null },
      prompt_a: "", prompt_b: "", dataset_warning: null, promotable: false, promote_hint: null,
    };
    const rows = comparisonRows(data);
    // Recall went from 50% to 75%: +25 points.
    expect(rows.find((r) => r.key === "recall")).toEqual({ key: "recall", a: "50%", b: "75%", d: "+25 pts" });
    // No delta for citation is shown as n/a; cost has no delta column.
    expect(rows.map((r) => r.key)).toEqual(["recall", "precision", "citation", "cost"]);
    expect(rows.find((r) => r.key === "cost")?.d).toBe("");
  });
});

describe("errorText", () => {
  it("AC-39: a refused promote shows the server's reason, any other failure the fallback, success nothing", () => {
    // The 409 message explains why the run cannot be promoted.
    expect(errorText(new ApiError("config equals the current one", 409), "Promote failed")).toBe("config equals the current one");
    expect(errorText(new Error("offline"), "Promote failed")).toBe("Promote failed");
    expect(errorText(null, "Promote failed")).toBeNull();
  });
});
