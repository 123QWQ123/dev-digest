import type { Container } from '../../platform/container.js';
import { BlastRepository } from './repository.js';
import { BlastService, type BlastLogger } from './service.js';

/** Module composition root: builds the blast service from the app container. */
export function createBlastService(
  container: Pick<Container, 'db' | 'repoIntel'>,
  log: BlastLogger,
): BlastService {
  // `repoIntel` is a lazy class getter: read it explicitly, never spread the container.
  return new BlastService({ repoIntel: container.repoIntel, log }, new BlastRepository(container.db));
}
