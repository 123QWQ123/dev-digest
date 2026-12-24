import { describe, it, expect } from "vitest";
import {
  categoryColor,
  formatClockTime,
  formatFullTime,
  formatIntervalBorder,
  formatLatency,
  formatPercent,
  formatRangeStart,
  toPercent,
} from "./helpers";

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

  it.each(["constructor", "toString"])("AC-36: a stored category named %s gets the neutral colour", (name) => {
    // the stored category is free text, so a member of every object is as unknown as any other word
    expect(categoryColor(name)).toBe("var(--text-muted)");
  });
});

/** An instant given in local parts, so the expected text does not depend on the machine's time zone. */
const local = (month: number, day: number, hour: number, minute: number) =>
  new Date(2026, month, day, hour, minute).toISOString();
const DECEMBER = 11;

describe("formatIntervalBorder", () => {
  it("AC-27: shows the time within a day and the date otherwise, in local time", () => {
    const iso = local(DECEMBER, 24, 14, 20);

    // AC-27: 4-hour intervals are told apart by their time, in 24-hour format (AC-34)
    expect(formatIntervalBorder(iso, "1")).toBe("14:20");
    // AC-27: daily intervals by their date
    expect(formatIntervalBorder(iso, "30")).toBe("Dec 24");
  });
});

describe("times of day", () => {
  it.each([
    [0, 0, "00:00"],
    [14, 20, "14:20"],
    [23, 59, "23:59"],
  ])("AC-34: %i h %i min reads %s in clock, day and time, and full time", (hour, minute, out) => {
    const iso = local(DECEMBER, 23, hour, minute);

    // AC-34: 24-hour clock although "en" defaults to 12 hours; midnight is "00:00", never "24:00"
    expect(formatClockTime(iso)).toBe(out);
    // AC-28: the start of a one-day range has the day and the 24-hour time
    expect(formatRangeStart(iso, "1")).toBe(`Dec 23 ${out}`);
    // AC-34: the full time of the tooltip is in the same format
    expect(formatFullTime(iso)).toBe(`Dec 23, 2026, ${out}`);
  });
});
