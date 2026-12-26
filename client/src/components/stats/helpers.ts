/** Usage-stats formatting shared by the Skills and Agents Stats tabs and cards. */
import type { CategoryCount, FindingCategory, StatsPeriod } from "@devdigest/shared";

/** Rate 0..1 → whole percent; null (nothing to divide by) → null. */
export function toPercent(rate: number | null | undefined): number | null {
  return rate == null || !Number.isFinite(rate) ? null : Math.round(rate * 100);
}

/** "74%" or "—" when the rate is unknown. */
export function formatPercent(rate: number | null | undefined): string {
  const p = toPercent(rate);
  return p == null ? "—" : `${p}%`;
}

/** Finding category → legend colour (unknown categories fall back to muted). */
export const CATEGORY_COLOR: Record<string, string> = {
  security: "var(--crit)",
  bug: "var(--warn)",
  perf: "#a78bfa",
  style: "var(--info)",
  test: "var(--ok)",
};

export function categoryColor(category: string): string {
  // The stored category is free text: "constructor" must not reach the object's prototype.
  const color = Object.hasOwn(CATEGORY_COLOR, category) ? CATEGORY_COLOR[category] : undefined;
  return color ?? "var(--text-muted)";
}

/** Legend order of the five finding categories (SPEC-10 AC-36). */
const CATEGORY_ORDER: readonly FindingCategory[] = ["security", "bug", "perf", "style", "test"];

/** Legend rows: the five in order, 0 where nothing was served, then every other stored category as served. */
export function toCategoryRows(data: CategoryCount[]): CategoryCount[] {
  const counts = new Map(data.map((d) => [d.category, d.count]));
  const five = new Set<string>(CATEGORY_ORDER);
  return [
    ...CATEGORY_ORDER.map((category) => ({ category, count: counts.get(category) ?? 0 })),
    ...data.filter((d) => !five.has(d.category)),
  ];
}

/** Average latency: "—" unknown, "850 ms" under a second, else "12.4 s". */
export function formatLatency(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/* Times of day are 24-hour (SPEC-10 AC-34) in the browser's time zone; no view formats one itself. */

/** `h23` prints midnight as "00:00"; `hour12: false` can print "24:00". */
const CLOCK: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

/** "14:20". */
export function formatClockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en", CLOCK);
}

/** "Dec 24". */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" });
}

/** "Dec 24, 2026, 14:20". */
export function formatFullTime(iso: string): string {
  return `${formatDay(iso)}, ${new Date(iso).getFullYear()}, ${formatClockTime(iso)}`;
}

/** Interval border: the time within a day, the date otherwise. */
export function formatIntervalBorder(iso: string, period: StatsPeriod): string {
  return period === "1" ? formatClockTime(iso) : formatDay(iso);
}

/** Start of the period next to the period choice: with the time only for one day. */
export function formatRangeStart(iso: string, period: StatsPeriod): string {
  return period === "1" ? `${formatDay(iso)} ${formatClockTime(iso)}` : formatDay(iso);
}
