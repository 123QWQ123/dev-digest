/** Usage-stats formatting shared by the Skills and Agents Stats tabs and cards. */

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
  return CATEGORY_COLOR[category] ?? "var(--text-muted)";
}

/** Average latency: "—" unknown, "850 ms" under a second, else "12.4 s". */
export function formatLatency(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}
