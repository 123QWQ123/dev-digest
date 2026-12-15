import { describe, it, expect } from "vitest";
import { recordOutcome } from "./outcome.js";

const verdict = (score: number) => ({ results: [], passed: 0, total: 1, score });

describe("recordOutcome", () => {
  it("an explicit assertion result wins over 'the session did not error'", () => {
    // A workflow case whose expect() failed must be recorded as a failure even with isError=false.
    expect(recordOutcome({ isError: false, passed: false })).toBe(false);
    // And a case whose asserts all held is a pass.
    expect(recordOutcome({ isError: false, passed: true })).toBe(true);
  });

  it("a failed grounding gate is a failure regardless of anything else", () => {
    // Grounding < 1 short-circuits: the judge is skipped and the case failed.
    expect(recordOutcome({ isError: false, grounded: 0.5, verdict: verdict(1), threshold: 0.6 })).toBe(false);
  });

  it("a judge was expected but returned no verdict -> failure, not 'no error'", () => {
    // The judge threw (no parseable JSON): the quality was never shown, so the case did not pass.
    expect(recordOutcome({ isError: false, grounded: 1, expectVerdict: true, threshold: 0.6 })).toBe(false);
  });

  it("a verdict is compared to the threshold", () => {
    // At the threshold the case passes (>=).
    expect(recordOutcome({ isError: false, verdict: verdict(0.6), threshold: 0.6 })).toBe(true);
    // Below it the case fails.
    expect(recordOutcome({ isError: false, verdict: verdict(0.5), threshold: 0.6 })).toBe(false);
  });

  it("with no grounding, verdict or assertion result, falls back to the session's own error flag", () => {
    // Nothing else to judge by: a session error is a failure.
    expect(recordOutcome({ isError: true })).toBe(false);
    // And a clean session is a pass.
    expect(recordOutcome({ isError: false })).toBe(true);
  });
});
