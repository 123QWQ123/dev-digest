import type { Container } from '../../platform/container.js';
import { AgentsService } from './service.js';
import { AgentStatsService } from './stats-service.js';
import { AgentStatsRepository } from './repository/stats.repo.js';

/** Module composition root: builds the agents service from the app container. */
export function createAgentsService(container: Pick<Container, 'agentsRepo' | 'llm'>): AgentsService {
  return new AgentsService(container, container.agentsRepo);
}

/** Builds the usage-stats service (SPEC-10). */
export function createAgentStatsService(
  container: Pick<Container, 'agentsRepo' | 'db'>,
): AgentStatsService {
  return new AgentStatsService(container.agentsRepo, new AgentStatsRepository(container.db));
}
