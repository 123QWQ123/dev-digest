import type { BlastRadiusReport } from '@devdigest/shared';
import { NotFoundError } from '../../platform/errors.js';
import type { RepoIntel } from '../repo-intel/index.js';
import type { BlastRepository } from './repository.js';
import { buildBlastReport } from './index.js';

export type BlastRepo = Pick<BlastRepository, 'findPr' | 'listFilePaths'>;

export interface BlastLogger {
  info(obj: unknown, msg?: string): void;
}

export interface BlastDeps {
  repoIntel: Pick<RepoIntel, 'getBlastRadius'>;
  /** repo-intel `MAX_CALLERS_PER_SYMBOL`, injected by compose.ts (no runtime import of repo-intel here). */
  maxCallersPerSymbol: number;
  log: BlastLogger;
}

/**
 * Blast radius use case. Reads the PRECOMPUTED repo-intel index only (`fallback:false`):
 * no re-parse, no clone access, no LLM. The report itself is a pure function.
 */
export class BlastService {
  constructor(
    private deps: BlastDeps,
    private repo: BlastRepo,
  ) {}

  async get(workspaceId: string, prId: string): Promise<BlastRadiusReport> {
    const pr = await this.repo.findPr(workspaceId, prId);
    if (!pr) throw new NotFoundError('Pull request not found');

    const started = Date.now();
    const files = await this.repo.listFilePaths(prId);
    const { maxCallersPerSymbol } = this.deps;

    // Nothing changed → nothing to ask the index.
    const result =
      files.length === 0
        ? { changedSymbols: [], callers: [] }
        : await this.deps.repoIntel.getBlastRadius(pr.repoId, files, { fallback: false });

    const report = buildBlastReport({ result, changedFileCount: files.length, maxCallersPerSymbol });
    this.deps.log.info(
      {
        prId,
        repoId: pr.repoId,
        files: files.length,
        degraded: report.degraded,
        reason: report.reason,
        symbols: report.stats.symbols,
        callers: report.stats.callers,
        endpoints: report.stats.endpoints,
        crons: report.stats.crons,
        ms: Date.now() - started,
      },
      'blast radius: read precomputed repo-intel index (no re-parse, no LLM)',
    );
    return report;
  }
}
