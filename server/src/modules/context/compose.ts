import type { Container } from '../../platform/container.js';
import { createProjectContextBudgetReader } from '../settings/index.js';
import { RESYNC_JOB_KIND } from '../repo-intel/types.js';
import { ContextRepository } from './repository.js';
import { ContextService, type ContextLogger } from './service.js';

/** Token counts by (repo, path, size, mtime). Module-level: survives across requests and runs. */
const tokenCache = new Map<string, number | null>();

/** Module composition root: builds the context service from the app container. */
export function createContextService(
  container: Pick<Container, 'db' | 'config' | 'docs' | 'tokenizer' | 'agentsRepo'>,
  log: ContextLogger,
  /** Only the routes start jobs; the run / brief resolvers need no job runner. */
  jobs?: Container['jobs'],
): ContextService {
  return new ContextService(
    {
      roots: container.config.projectContextRoots,
      // Explicit getters: docs/tokenizer are lazy class getters, a spread would drop them.
      docs: container.docs,
      tokenizer: container.tokenizer,
      readBudget: createProjectContextBudgetReader(container),
      enabledAgentIds: async (workspaceId) => (await container.agentsRepo.listEnabled(workspaceId)).map((a) => a.id),
      effectiveSkills: async (agentId) =>
        (await container.agentsRepo.effectiveSkills(agentId)).map((l) => ({ id: l.skill.id, name: l.skill.name })),
      tokenCache,
      // Fresh per call: routes build the service once per app, so no state leaks between apps.
      reindex: {
        jobKind: RESYNC_JOB_KIND,
        enqueue: async (workspaceId, repoId) => {
          if (!jobs) throw new Error('reindex needs the job runner');
          return jobs.enqueueOnce(workspaceId, RESYNC_JOB_KIND, { repoId }, repoId);
        },
        now: () => Date.now(),
        starts: new Map(),
        pending: new Map(),
      },
      log,
    },
    new ContextRepository(container.db),
  );
}
