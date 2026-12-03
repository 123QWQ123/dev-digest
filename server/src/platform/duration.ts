import prettyMs from 'pretty-ms';

/**
 * Human-readable duration of an agent run for logs and the run timeline,
 * e.g. "1m 12s" (or "1m" with DURATION_STYLE=compact). A run that is still
 * going is measured up to now.
 */
export function formatRunDuration(startedAt: Date, finishedAt: Date | null): string {
  const ms = (finishedAt ?? new Date()).getTime() - startedAt.getTime();
  // Sub-second runs are shown as-is.
  if (ms < 1000) return `${ms}s`;
  return prettyMs(ms, { compact: process.env.DURATION_STYLE === 'compact' });
}
