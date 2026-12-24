import { describe, it, expect } from "vitest";
import { categoryColor, formatLatency, formatPercent, toPercent, formatIntervalBorder } from "./helpers";

describe("stats helpers", () => {
  it("rounds a rate to a whole percent; unknown stays unknown", () => {
    expect(toPercent(0.736)).toBe(74);
    expect(toPercent(0)).toBe(0);
    expect(toPercent(null)).toBeNull();
    expect(formatPercent(1)).toBe("100%");
    expect(formatPercent(undefined)).toBe("—");
  });

  it.each([
    [null, "—"],
    [850.4, "850 ms"],
    [12_400, "12.4 s"],
  ])("formatLatency %s → %s", (ms, out) => {
    // unknown stays a dash; a duration always carries its unit
    expect(formatLatency(ms)).toBe(out);
  });

  it("falls back to a muted colour for an unknown category", () => {
    expect(categoryColor("security")).toBe("var(--crit)");
    expect(categoryColor("docs")).toBe("var(--text-muted)");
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
