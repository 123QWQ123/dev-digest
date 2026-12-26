import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Container } from '../../platform/container.js';
import { CiRepository } from './repository.js';
import { CiService } from './service.js';
import type { CiLogger } from './ports.js';

const RUNNER_BUNDLE = fileURLToPath(new URL('../../../../agent-runner/dist/index.js', import.meta.url));

/** The bundled runner text, or null when `agent-runner` has not been built (ENOENT). */
async function readRunnerBundle(): Promise<string | null> {
  try {
    return await readFile(RUNNER_BUNDLE, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** Module composition root: builds the ci service from the app container. */
export function createCiService(
  container: Pick<Container, 'db' | 'agentsRepo' | 'github'>,
  log: CiLogger,
): CiService {
  return new CiService(
    {
      agents: container.agentsRepo,
      github: () => container.github(),
      readRunnerBundle,
      log,
    },
    new CiRepository(container.db),
  );
}
