import type { GitHubClient, PrHistoryReport } from '@devdigest/shared';
import { ConfigError, NotFoundError } from '../../platform/errors.js';
import { HISTORY_CACHE_MAX, HISTORY_COMMITS_PER_FILE, HISTORY_MAX_FILES, HISTORY_TTL_MS } from './constants.js';
import { aggregatePriorPrs, selectHistoryPaths } from './domain/history.js';
import type { BlastRepository } from './repository.js';

export type HistoryRepo = Pick<BlastRepository, 'findPrWithRepo' | 'listChangedFiles'>;

export interface HistoryLogger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
}

export interface HistoryDeps {
  github: () => Promise<Pick<GitHubClient, 'listPullsTouchingPaths'>>;
  log: HistoryLogger;
  now?: () => number;
}

interface CacheEntry {
  at: number;
  promise: Promise<PrHistoryReport>;
}

const empty = (
  reason: PrHistoryReport['reason'],
  considered: number,
  total: number,
): PrHistoryReport => ({
  history: [],
  status: reason === 'no_files' ? 'ok' : 'unavailable',
  reason,
  files_considered: considered,
  files_total: total,
});

/**
 * Prior PRs use case: ONE batched GitHub GraphQL request per `(prId, headSha)`, cached for
 * `HISTORY_TTL_MS`; concurrent callers share the in-flight request. Failed lookups are not cached.
 */
export class PrHistoryService {
  private cache = new Map<string, CacheEntry>();

  constructor(
    private deps: HistoryDeps,
    private repo: HistoryRepo,
  ) {}

  async get(workspaceId: string, prId: string): Promise<PrHistoryReport> {
    const pr = await this.repo.findPrWithRepo(workspaceId, prId);
    if (!pr) throw new NotFoundError('Pull request not found');

    const now = (this.deps.now ?? Date.now)();
    const key = `${pr.id}:${pr.headSha}`;
    const hit = this.cache.get(key);
    if (hit && now - hit.at < HISTORY_TTL_MS) return hit.promise;

    const promise = this.load(pr);
    this.cache.set(key, { at: now, promise });
    this.evict();
    const report = await promise;
    // Only a successful lookup stays cached.
    if (report.status !== 'ok' && this.cache.get(key)?.promise === promise) this.cache.delete(key);
    return report;
  }

  private evict(): void {
    while (this.cache.size > HISTORY_CACHE_MAX) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) return;
      this.cache.delete(oldest);
    }
  }

  private async load(pr: { id: string; number: number; owner: string; name: string }): Promise<PrHistoryReport> {
    const files = await this.repo.listChangedFiles(pr.id);
    const paths = selectHistoryPaths(files, HISTORY_MAX_FILES);
    if (paths.length === 0) return empty('no_files', 0, files.length);

    let github: Awaited<ReturnType<HistoryDeps['github']>>;
    try {
      github = await this.deps.github();
    } catch (err) {
      if (err instanceof ConfigError) return empty('no_token', paths.length, files.length);
      this.deps.log.warn({ prId: pr.id, err: errMessage(err) }, 'prior PRs: GitHub client unavailable');
      return empty('github_error', paths.length, files.length);
    }

    try {
      const perPath = await github.listPullsTouchingPaths(
        { owner: pr.owner, name: pr.name },
        paths,
        HISTORY_COMMITS_PER_FILE,
      );
      const history = aggregatePriorPrs(perPath, pr.number);
      this.deps.log.info({ prId: pr.id, files: paths.length, prs: history.length }, 'prior PRs: GitHub history read');
      return { history, status: 'ok', reason: null, files_considered: paths.length, files_total: files.length };
    } catch (err) {
      // Message only: never the token, headers or response body.
      this.deps.log.warn({ prId: pr.id, err: errMessage(err) }, 'prior PRs: GitHub request failed');
      return empty('github_error', paths.length, files.length);
    }
  }
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'unknown error';
}
