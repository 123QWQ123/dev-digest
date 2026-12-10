/**
 * M1 run-cost formatting (client/specs/m1-run-cost.md).
 * Missing data is ALWAYS "—", never "$0.00": `null`/`undefined` = unknown
 * (pre-M1 run, failed run, unpriced model); a real 0 = known free model.
 */
export const NO_COST = "—";

/** USD with adaptive precision: <$0.01 → 4 dp, <$1 → 3 dp, else 2 dp. */
export function formatCost(usd: number | null | undefined): string {
  if (usd == null || !Number.isFinite(usd)) return NO_COST;
  if (usd === 0) return "$0.00";
  const dp = usd < 0.01 ? 4 : usd < 1 ? 3 : 2;
  return `$${usd.toFixed(dp)}`;
}

/** Integer with narrow-no-break-space thousands separators: 9119 → "9 119". */
export function formatTokenCount(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Compact token count for tight spots: 950 → "950", 8200 → "8.2K", 12000 → "12K", 1300000 → "1.3M". */
export function formatTokensCompact(n: number): string {
  const v = Math.round(n);
  if (v < 1_000) return String(v);
  const scaled = (x: number, unit: string) =>
    `${x < 10 ? x.toFixed(1).replace(/\.0$/, "") : Math.round(x)}${unit}`;
  // Pick the unit after rounding: 999_600 → 999.6K rounds to "1000K", so it is "1M".
  return Math.round(v / 1_000) < 1_000 ? scaled(v / 1_000, "K") : scaled(v / 1_000_000, "M");
}
