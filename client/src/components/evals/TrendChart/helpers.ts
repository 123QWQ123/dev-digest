import type { EvalTrendPoint } from "@devdigest/shared";

/** Recharts rows: ratios as whole percents so the Y axis reads 0–100. */
export function toChartRows(trend: readonly EvalTrendPoint[]) {
  return trend.map((p, i) => ({
    i,
    recall: p.recall == null ? null : Math.round(p.recall * 100),
    precision: p.precision == null ? null : Math.round(p.precision * 100),
    citation: p.grounding_pass_rate == null ? null : Math.round(p.grounding_pass_rate * 100),
  }));
}

/** Oldest first, so the chart reads left → right. */
export function byOldest(trend: readonly EvalTrendPoint[]): EvalTrendPoint[] {
  return [...trend].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
}
