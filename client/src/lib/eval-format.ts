/* eval-format.ts — display rules for eval metrics, shared by the Evals tab and the dashboards.
   `null` always means "n/a" (undefined denominator) and renders as an em dash, never 0. */

export const EVAL_NA = "—";

/** 0..1 ratio → "85%". */
export function formatRatio(v: number | null | undefined): string {
  return v == null ? EVAL_NA : `${Math.round(v * 100)}%`;
}

/** Counters are means over trials, rounded to one decimal: 3 → "3", 2.5 → "2.5". */
export function formatCounter(v: number | null | undefined): string {
  return v == null ? EVAL_NA : String(Math.round(v * 10) / 10);
}

/** Change of a ratio in percentage points with an explicit sign (text, not colour): "+5 pts", "−3 pts", "±0 pts". */
export function formatDeltaPoints(d: number | null | undefined): string {
  if (d == null) return EVAL_NA;
  const points = Math.round(d * 1000) / 10;
  if (points === 0) return "±0 pts";
  return `${points > 0 ? "+" : "−"}${Math.abs(points)} pts`;
}
