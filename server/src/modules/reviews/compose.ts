import type { Container } from '../../platform/container.js';
import { createIntentService, type IntentLogger } from '../intent/index.js';
import { createProjectContextResolver } from '../context/index.js';
import { ReviewService, type ReviewServiceDeps } from './service.js';

/** Module composition root: builds the review service from the app container. */
export function createReviewService(
  container: ReviewServiceDeps & Pick<Container, 'reviewRepo' | 'db' | 'github' | 'config' | 'docs'>,
  log: IntentLogger,
): ReviewService {
  return new ReviewService(
    container,
    container.reviewRepo,
    createIntentService(container, log),
    createProjectContextResolver(container, log),
  );
}
