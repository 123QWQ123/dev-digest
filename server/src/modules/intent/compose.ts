import type { Container } from '../../platform/container.js';
import { createFeatureModelResolver } from '../settings/index.js';
import { IntentRepository } from './repository.js';
import { IntentService, type InFlightEntry, type IntentLogger } from './service.js';

/**
 * In-flight derivations by `pr_id:head_sha`. Module-level (not per service
 * instance) so manual requests and review runs in this process share one lock.
 */
const inFlight = new Map<string, InFlightEntry>();

/** Module composition root: builds the intent service from the app container. */
export function createIntentService(
  container: Pick<Container, 'db' | 'llm' | 'git' | 'github' | 'tokenizer'>,
  log: IntentLogger,
): IntentService {
  return new IntentService(
    {
      // Explicit getters: git/tokenizer are lazy class getters, a spread would drop them.
      llm: (id) => container.llm(id),
      git: () => container.git,
      github: () => container.github(),
      resolveModel: createFeatureModelResolver(container),
      countTokens: (text) => container.tokenizer.count(text),
      inFlight,
      log,
    },
    new IntentRepository(container.db),
  );
}
