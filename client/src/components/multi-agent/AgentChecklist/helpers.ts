import type { Agent } from "@devdigest/shared";
import { MS_PER_SECOND, SECONDS_DECIMALS } from "./constants";

export interface Estimate {
  seconds: number;
  /** Average cost in USD; null = unknown (never coalesced to 0). */
  cost: number | null;
}

const roundSeconds = (ms: number): number => Number((ms / MS_PER_SECOND).toFixed(SECONDS_DECIMALS));

/** Per-agent estimate from the 30-day stats; null when the agent has no finished run to average. */
export function agentEstimate(agent: Agent): Estimate | null {
  const stats = agent.stats;
  if (!stats || stats.runs <= 0 || stats.avg_duration_ms == null) return null;
  return { seconds: roundSeconds(stats.avg_duration_ms), cost: stats.avg_cost_usd };
}

/**
 * Total for a parallel fan-out: the slowest agent's duration, the sum of the known average costs.
 * Agents without history are left out; null when none of the selected agents has history.
 */
export function totalEstimate(selected: Agent[]): Estimate | null {
  const estimates = selected.map(agentEstimate).filter((e): e is Estimate => e !== null);
  if (estimates.length === 0) return null;
  const costs = estimates.map((e) => e.cost).filter((c): c is number => c !== null);
  return {
    seconds: Math.max(...estimates.map((e) => e.seconds)),
    cost: costs.length > 0 ? costs.reduce((sum, c) => sum + c, 0) : null,
  };
}
