import type { GitClient, UnifiedDiff } from '@devdigest/shared';
import { parseUnifiedDiff } from '@devdigest/reviewer-core';
import type { PullRow, RepoRow } from '../../db/rows.js';

/** What the loader needs from the container (explicit deps, not a service locator). */
export interface DiffLoaderDeps {
  git: Pick<GitClient, 'diff'>;
}

/** The one repository capability the loader needs (any module's repository satisfies it). */
export interface PrFilesSource {
  getPrFiles(prId: string): Promise<{ path: string; patch: string | null }[]>;
}

/**
 * Load the unified diff for a PR. Prefers a real `git diff base...head`; falls
 * back to assembling a synthetic unified diff from the persisted pr_files
 * patches (so the reviewer works even before a clone completes / in tests).
 */
export async function loadDiff(
  container: DiffLoaderDeps,
  repo: PrFilesSource,
  pull: Pick<PullRow, 'id' | 'base' | 'headSha'>,
  repoRow: Pick<RepoRow, 'owner' | 'name'>,
): Promise<UnifiedDiff> {
  try {
    const diff = await container.git.diff(
      { owner: repoRow.owner, name: repoRow.name },
      pull.base,
      pull.headSha,
    );
    if (diff.files.length > 0) return diff;
  } catch {
    /* fall through to pr_files reconstruction */
  }
  return diffFromPrFiles(repo, pull.id);
}

/** Reconstruct a UnifiedDiff from persisted pr_files patches. */
export async function diffFromPrFiles(repo: PrFilesSource, prId: string): Promise<UnifiedDiff> {
  const files = await repo.getPrFiles(prId);
  const parts: string[] = [];
  for (const f of files) {
    if (!f.patch) continue;
    parts.push(`diff --git a/${f.path} b/${f.path}`);
    parts.push(`--- a/${f.path}`);
    parts.push(`+++ b/${f.path}`);
    parts.push(f.patch);
  }
  return parseUnifiedDiff(parts.join('\n'));
}
