import { describe, it, expect } from "vitest";
import { formatCounter, formatDeltaPoints, formatRatio } from "./eval-format";

describe("eval-format", () => {
  it("formats n/a as a dash, never 0", () => {
    expect(formatRatio(null)).toBe("—");
    expect(formatRatio(0)).toBe("0%");
    expect(formatCounter(null)).toBe("—");
    expect(formatDeltaPoints(null)).toBe("—");
  });
  it("formats ratios, counters and signed deltas", () => {
    expect(formatRatio(0.856)).toBe("86%");
    expect(formatCounter(2.54)).toBe("2.5");
    expect(formatCounter(3)).toBe("3");
    expect(formatDeltaPoints(0.05)).toBe("+5 pts");
    expect(formatDeltaPoints(-0.125)).toBe("−12.5 pts");
    expect(formatDeltaPoints(0)).toBe("±0 pts");
  });
});
