import type { Container } from '../../platform/container.js';
import { createProjectContextResolver } from '../context/index.js';
import { ReviewContextBuilder, type ContextBuilderDeps } from './context-builder.js';

export { contextToReviewInput } from './context-builder.js';
export type {
  ReviewContext,
  ContextLog,
  ContextSkill,
  BuildContextInput,
  ContextBuilderDeps,
} from './context-builder.js';
export type { ReviewContextBuilder };

/** Public surface for other modules (evals): the shared review-context builder. */
export function createReviewContextBuilder(
  container: ContextBuilderDeps &
    Pick<Container, 'agentsRepo' | 'db' | 'config' | 'docs' | 'tokenizer'>,
  log: { warn: (obj: object, msg: string) => void },
): ReviewContextBuilder {
  return new ReviewContextBuilder(
    container,
    container.agentsRepo,
    createProjectContextResolver(container, log),
  );
}
