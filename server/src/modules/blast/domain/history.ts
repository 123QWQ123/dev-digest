import type { PathPullRef, PrHistoryItem } from '@devdigest/shared';
import { HISTORY_MAX_FILES, HISTORY_MAX_ITEMS } from '../constants.js';

/** Pure rules for the "Prior PRs touching these files" block. No I/O. */

export interface ChangedFile {
  path: string;
  additions: number;
  deletions: number;
}

/** Highest-churn files first (ties: path), capped. */
export function selectHistoryPaths(files: readonly ChangedFile[], max = HISTORY_MAX_FILES): string[] {
  return [...files]
    .sort((a, b) => b.additions + b.deletions - (a.additions + a.deletions) || a.path.localeCompare(b.path))
    .slice(0, max)
    .map((f) => f.path);
}

/**
 * Overlap is counted per PR number. The current PR and PRs that were never merged are
 * excluded. Order: overlap desc → merged_at desc → number desc; capped.
 */
export function aggregatePriorPrs(
  perPath: ReadonlyArray<{ path: string; pulls: readonly PathPullRef[] }>,
  currentPrNumber: number,
  limit = HISTORY_MAX_ITEMS,
): PrHistoryItem[] {
  const byNumber = new Map<number, { pr: PathPullRef & { merged_at: string }; files: Set<string> }>();
  for (const { path, pulls } of perPath) {
    for (const pr of pulls) {
      if (pr.number === currentPrNumber || pr.merged_at === null) continue;
      const entry = byNumber.get(pr.number) ?? { pr: { ...pr, merged_at: pr.merged_at }, files: new Set<string>() };
      entry.files.add(path);
      byNumber.set(pr.number, entry);
    }
  }
  return [...byNumber.values()]
    .sort(
      (a, b) =>
        b.files.size - a.files.size ||
        b.pr.merged_at.localeCompare(a.pr.merged_at) ||
        b.pr.number - a.pr.number,
    )
    .slice(0, limit)
    .map(({ pr, files }) => ({
      pr_number: pr.number,
      title: pr.title,
      merged_at: pr.merged_at,
      author: pr.author,
      files_overlap: [...files].sort(),
      notes: '',
    }));
}
