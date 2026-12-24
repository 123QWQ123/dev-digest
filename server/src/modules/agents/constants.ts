/** Constants for the agents module. */
import { DAY_MS } from '../_shared/domain/period.js';

/** Initial config version recorded for a newly-created agent. */
export const INITIAL_AGENT_VERSION = 1;

/** Default agent description when none is supplied on insert. */
export const DEFAULT_AGENT_DESCRIPTION = '';

/** How many recent done runs feed the Stats trend line. */
export const STATS_TREND_RUNS = 20;

/** How many recent counted runs feed an agent row's findings trend on the performance page. */
export const PERF_TREND_RUNS = 10;

/** How many skills the agent Stats tab lists. */
export const TOP_SKILLS_LIMIT = 5;

/** Page size of an agent's run history. */
export const RUN_HISTORY_PAGE_SIZE = 20;

const HOUR_MS = 60 * 60 * 1000;

/** `count` equal intervals of `intervalMs`, counted back from now. */
export interface BucketPlan {
  intervalMs: number;
  count: number;
}

/** Findings by severity (AC-16), by period in days. 5 × 7 days overshoot 30: the oldest is cut. */
export const SEVERITY_BUCKET_PLANS = {
  '1': { intervalMs: 4 * HOUR_MS, count: 6 },
  '7': { intervalMs: DAY_MS, count: 7 },
  '30': { intervalMs: 7 * DAY_MS, count: 5 },
} as const satisfies Record<string, BucketPlan>;

/** Runs over time (AC-27), by period in days. */
export const RUN_LINE_PLANS = {
  '1': { intervalMs: 4 * HOUR_MS, count: 6 },
  '7': { intervalMs: DAY_MS, count: 7 },
  '30': { intervalMs: DAY_MS, count: 30 },
} as const satisfies Record<string, BucketPlan>;
