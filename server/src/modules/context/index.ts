import type { Container } from '../../platform/container.js';
import { createContextService } from './compose.js';
import type { RunContextResult } from './helpers.js';

/** Public surface of the context module for other modules (the review executor). */
export type ProjectContextResolver = (
  workspaceId: string,
  repoId: string,
  agentId: string,
  skills: readonly { id: string; name: string }[],
) => Promise<RunContextResult>;

export type { RunContextResult };

/** Resolver of the attached project documents of a review run; never throws. */
export function createProjectContextResolver(
  container: Pick<Container, 'db' | 'config' | 'docs' | 'tokenizer' | 'agentsRepo'>,
  log: { warn: (obj: object, msg: string) => void } = { warn: () => {} },
): ProjectContextResolver {
  const service = createContextService(container, log);
  return (workspaceId, repoId, agentId, skills) => service.resolveForRun(workspaceId, repoId, agentId, skills);
}
