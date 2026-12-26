/**
 * Period arithmetic of the usage stats (SPEC-10), shared by the modules that serve them.
 * Pure: the caller passes the `now` of its own clock.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of a period of `days` × 24 h that ends at `now`. */
export function daysBefore(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}
