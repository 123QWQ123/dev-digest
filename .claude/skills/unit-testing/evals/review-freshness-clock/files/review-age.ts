export interface ReviewRun {
  id: string;
  status: 'running' | 'done' | 'failed';
  finishedAt: string | null;
}

export type Freshness = 'pending' | 'fresh' | 'stale';

const DAY_MS = 24 * 60 * 60 * 1000;

export function reviewFreshness(run: ReviewRun, maxAgeMs = DAY_MS): Freshness {
  if (run.status === 'running' || run.finishedAt === null) return 'pending';
  const age = Date.now() - Date.parse(run.finishedAt);
  return age > maxAgeMs ? 'stale' : 'fresh';
}

export function formatAge(finishedAt: string): string {
  const minutes = Math.floor((Date.now() - Date.parse(finishedAt)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
