import type { Container } from '../../platform/container.js';
import { MAX_CALLERS_PER_SYMBOL } from '../repo-intel/index.js';
import { BlastRepository } from './repository.js';
import { PrHistoryService, type HistoryLogger } from './history-service.js';
import { BlastService, type BlastLogger } from './service.js';

/** Module composition root: builds the blast service from the app container. */
export function createBlastService(
  container: Pick<Container, 'db' | 'repoIntel'>,
  log: BlastLogger,
): BlastService {
  // `repoIntel` is a lazy class getter: read it explicitly, never spread the container.
  return new BlastService(
    { repoIntel: container.repoIntel, maxCallersPerSymbol: MAX_CALLERS_PER_SYMBOL, log },
    new BlastRepository(container.db));
}

/** Builds the Prior PRs service; GitHub is resolved lazily (no token → `no_token`, not an error). */
export function createBlastHistoryService(
  container: Pick<Container, 'db' | 'github'>,
  log: HistoryLogger,
): PrHistoryService {
  return new PrHistoryService({ github: () => container.github(), log }, new BlastRepository(container.db));
}
