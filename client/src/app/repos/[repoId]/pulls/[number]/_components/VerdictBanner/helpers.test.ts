import { describe, it, expect } from "vitest";
import { countBlockers } from "./helpers";

describe("countBlockers", () => {
  it("counts open CRITICAL findings only", () => {
    expect(
      countBlockers([
        { severity: "CRITICAL", dismissed_at: null },
        { severity: "CRITICAL", dismissed_at: "2026-12-10T10:00:00Z" },
        { severity: "WARNING", dismissed_at: null },
      ]),
    ).toBe(1);
    expect(countBlockers([])).toBe(0);
  });
});
