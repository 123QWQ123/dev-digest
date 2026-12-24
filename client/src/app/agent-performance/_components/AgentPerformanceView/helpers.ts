/** Formatting of the Agent Performance page. */
import { formatCost } from "@/components/run-cost";

/** Differences smaller than this are float noise of the sums, not money. */
const COST_EPSILON = 0.00005;

/** "+$0.21" / "−$0.05": always signed, cents unless the difference is below one cent. */
export function formatCostDelta(delta: number): string {
  const abs = Math.abs(delta);
  if (abs < COST_EPSILON) return formatCost(0);
  const amount = abs < 0.01 ? formatCost(abs) : `$${abs.toFixed(2)}`;
  return `${delta > 0 ? "+" : "−"}${amount}`;
}
