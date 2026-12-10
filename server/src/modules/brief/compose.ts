import type { Container } from '../../platform/container.js';
import { buildBlastReport } from '../blast/index.js';
import { createBriefDocsResolver } from '../context/index.js';
import { createIntentService } from '../intent/index.js';
import { MAX_CALLERS_PER_SYMBOL } from '../repo-intel/index.js';
import { createFeatureModelResolver } from '../settings/index.js';
import { BriefRepository } from './repository.js';
import { BriefService, type BriefLogger } from './service.js';

/** Generations in flight by pr_id. Module-level: shared by every service instance in the process. */
const inFlight = new Set<string>();

/** Module composition root: builds the brief service from the app container. */
export function createBriefService(
  container: Pick<
    Container,
    'db' | 'llm' | 'github' | 'repoIntel' | 'tokenizer' | 'git' | 'config' | 'docs' | 'agentsRepo'
  >,
  log: BriefLogger,
): BriefService {
  const intent = createIntentService(container, log);
  return new BriefService(
    {
      llm: (id) => container.llm(id),
      github: () => container.github(),
      resolveModel: createFeatureModelResolver(container),
      intent: { get: (workspaceId, prId) => intent.get(workspaceId, prId) },
      // repoIntel is a lazy class getter: read it explicitly, never spread the container.
      blast: async (repoId, paths) => {
        const result =
          paths.length === 0
            ? { changedSymbols: [], callers: [] }
            : await container.repoIntel.getBlastRadius(repoId, paths, { fallback: false });
        return buildBlastReport({ result, changedFileCount: paths.length, maxCallersPerSymbol: MAX_CALLERS_PER_SYMBOL });
      },
      docs: createBriefDocsResolver(container, log),
      countTokens: (text) => container.tokenizer.count(text),
      inFlight,
      log,
    },
    new BriefRepository(container.db),
  );
}
