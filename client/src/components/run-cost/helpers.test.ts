import { describe, it, expect } from "vitest";
import { formatCost, formatTokenCount, formatTokensCompact } from "./helpers";

describe("formatCost", () => {
  it.each([
    [null, "—"],
    [undefined, "—"],
    [0, "$0.00"],
    [0.00128, "$0.0013"],
    [0.0141, "$0.014"],
    [0.06, "$0.060"],
    [1.239, "$1.24"],
  ])("%s → %s", (v, out) => {
    expect(formatCost(v)).toBe(out);
  });
});

describe("formatTokenCount", () => {
  it("groups thousands", () => {
    expect(formatTokenCount(9119)).toBe("9 119");
    expect(formatTokenCount(12011)).toBe("12 011");
    expect(formatTokenCount(950)).toBe("950");
  });
});

describe("formatTokensCompact", () => {
  it.each([
    [0, "0"],
    [950, "950"],
    [1000, "1K"],
    [1300, "1.3K"],
    [8200, "8.2K"],
    [12000, "12K"],
    [1_300_000, "1.3M"],
  ])("%s → %s", (v, out) => {
    expect(formatTokensCompact(v)).toBe(out);
  });
});

describe("formatTokensCompact rounding", () => {
  it("R1-5: picks the unit after rounding (999_600 → 1M, not 1000K)", () => {
    expect(formatTokensCompact(999_600)).toBe("1M");
    expect(formatTokensCompact(999_400)).toBe("999K");
  });
});
