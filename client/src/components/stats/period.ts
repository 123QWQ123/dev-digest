/** Period of the stats views, as written in `?period=`. Mirrors the shared `StatsPeriod` (types only). */
import type { StatsPeriod } from "@devdigest/shared";

export const STATS_PERIODS = ["1", "7", "30"] as const satisfies readonly StatsPeriod[];
export const DEFAULT_PERIOD: StatsPeriod = "30";

/** Missing or unknown value → the default. */
export function parsePeriod(value: string | null | undefined): StatsPeriod {
  return STATS_PERIODS.find((p) => p === value) ?? DEFAULT_PERIOD;
}
