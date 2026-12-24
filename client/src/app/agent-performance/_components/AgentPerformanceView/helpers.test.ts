import { describe, it, expect } from "vitest";
import { formatCostDelta, formatIntervalBorder } from "./helpers";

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

describe("formatIntervalBorder", () => {
  const iso = "2026-12-24T12:00:00Z";

  it("AC-27: shows the hour within a day and the date otherwise, in local time", () => {
    const date = new Date(iso);

    // AC-27: 4-hour intervals are told apart by their hour
    expect(formatIntervalBorder(iso, "1")).toBe(date.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }));
    // AC-27: daily intervals by their date
    expect(formatIntervalBorder(iso, "30")).toBe(date.toLocaleDateString("en", { month: "short", day: "numeric" }));
  });
});
