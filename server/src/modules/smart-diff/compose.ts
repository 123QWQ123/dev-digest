import type { Container } from '../../platform/container.js';
import { SmartDiffRepository } from './repository.js';
import { SmartDiffService } from './service.js';

/** Module composition root: builds the smart-diff service from the app container. */
export function createSmartDiffService(container: Pick<Container, 'db'>): SmartDiffService {
  return new SmartDiffService(new SmartDiffRepository(container.db));
}
