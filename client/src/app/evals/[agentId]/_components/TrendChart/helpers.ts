import type { EvalTrendPoint } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { EVAL_NA, formatRatio } from "@/lib/eval-format";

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

/** Message keys of the per-run fields, in display order (table columns and the details panel). */
export const POINT_FIELD_KEYS = [
  "fields.date",
  "fields.model",
  "fields.prompt",
  "fields.dataset",
  "recall",
  "precision",
  "citation",
  "fields.cost",
  "fields.trials",
] as const;

/** The shown value of each field of POINT_FIELD_KEYS for one run; a missing value reads as EVAL_NA. */
export function pointValues(p: EvalTrendPoint): string[] {
  return [
    new Date(p.started_at).toLocaleString(),
    p.model ?? EVAL_NA,
    p.agent_version == null ? EVAL_NA : `v${p.agent_version}`,
    `v${p.dataset_version}`,
    formatRatio(p.recall),
    formatRatio(p.precision),
    formatRatio(p.grounding_pass_rate),
    formatCost(p.cost_usd),
    String(p.trials),
  ];
}
