/** Formatting and ring colours of the Agent Performance page. */
import type { PerfCostSegment } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { SEGMENT_COLORS } from "./constants";

/** Differences smaller than this are float noise of the sums, not money. */
const COST_EPSILON = 0.00005;

/** "+$0.21" / "−$0.05": always signed, cents unless the difference is below one cent. */
export function formatCostDelta(delta: number): string {
  const abs = Math.abs(delta);
  if (abs < COST_EPSILON) return formatCost(0);
  const amount = abs < 0.01 ? formatCost(abs) : `$${abs.toFixed(2)}`;
  return `${delta > 0 ? "+" : "−"}${amount}`;
}

/** Colour of a part by its position in a ring; the colours repeat. */
export function ringColor(position: number): string {
  return SEGMENT_COLORS[position % SEGMENT_COLORS.length]!;
}

/** A split of zeros would draw nothing, so it is listed without a ring. */
export function hasRing(parts: PerfCostSegment[]): boolean {
  return parts.some((p) => p.value !== 0);
}

/** Agent id → colour of its part in the "Cost by agent" ring; empty when that split has no ring. */
export function agentColors(costByAgent: PerfCostSegment[]): Map<string, string> {
  const colors = new Map<string, string>();
  if (!hasRing(costByAgent)) return colors;
  // The part without a key (deleted agents) keeps its position, so the others keep their colours.
  costByAgent.forEach((part, i) => {
    if (part.key != null) colors.set(part.key, ringColor(i));
  });
  return colors;
}
