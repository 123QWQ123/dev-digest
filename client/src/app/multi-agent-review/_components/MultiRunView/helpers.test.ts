import { describe, expect, it } from "vitest";
import { formatColumnTokens } from "./helpers";

describe("formatColumnTokens (AC-21, AC-25: actual tokens per agent)", () => {
  it("sums input and output tokens in compact form", () => {
    // Expected: 8 000 in + 200 out = 8 200 tokens → "8.2K".
    expect(formatColumnTokens(8_000, 200)).toBe("8.2K");
  });

  it("counts a known side when the other side is unknown", () => {
    // Expected: only the input count is known → it alone is shown.
    expect(formatColumnTokens(950, null)).toBe("950");
  });

  it("shows a dash when both sides are unknown (never 0)", () => {
    // Expected: unknown tokens render "—", not "0", like unknown cost.
    expect(formatColumnTokens(null, null)).toBe("—");
  });
});
