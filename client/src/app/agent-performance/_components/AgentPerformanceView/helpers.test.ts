import { describe, it, expect } from "vitest";
import { formatCostDelta } from "./helpers";

describe("formatCostDelta", () => {
  it.each([
    [0.21000000000000002, "+$0.21"],
    [-0.05, "−$0.05"],
    [0.01, "+$0.01"],
    [0.004, "+$0.0040"],
    [1e-17, "$0.00"],
    [0, "$0.00"],
  ])("AC-9: %s reads %s", (delta, out) => {
    // AC-9: the difference is signed and in cents; below a cent it keeps its digits, float noise is zero
    expect(formatCostDelta(delta)).toBe(out);
  });
});
