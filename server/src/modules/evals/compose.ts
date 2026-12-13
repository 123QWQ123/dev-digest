import type { Container } from '../../platform/container.js';
import { createIntentService } from '../intent/index.js';
import { createReviewContextBuilder } from '../reviews/index.js';
import { EvalsRepository } from './repository.js';
import { EvalRunExecutor } from './run-executor.js';
import { EvalsService } from './service.js';

type EvalLogger = {
  info: (obj: object, msg: string) => void;
  warn: (obj: object, msg: string) => void;
  error: (obj: object, msg: string) => void;
};

/** Module composition root: builds the evals service (repository, review-context builder, executor). */
export function createEvalsService(
  container: Pick<
    Container,
    'db' | 'agentsRepo' | 'llm' | 'repoIntel' | 'config' | 'docs' | 'tokenizer' | 'git' | 'github'
  >,
  log: EvalLogger,
): EvalsService {
  const store = new EvalsRepository(container.db);
  // `llm` / `repoIntel` / `docs` are lazy class getters: read them explicitly, never spread the container.
  const contexts = createReviewContextBuilder(
    {
      db: container.db,
      agentsRepo: container.agentsRepo,
      llm: (provider) => container.llm(provider),
      repoIntel: container.repoIntel,
      config: container.config,
      docs: container.docs,
      tokenizer: container.tokenizer,
    },
    { warn: (o, m) => log.warn(o, m) },
  );
  const intents = createIntentService(container, { warn: (o, m) => log.warn(o as object, m ?? ''), info: (o, m) => log.info(o as object, m ?? '') });
  const executor = new EvalRunExecutor(store, contexts, intents, {
    info: (o, m) => log.info(o, m),
    error: (o, m) => log.error(o, m),
  });
  return new EvalsService({ agents: container.agentsRepo, executor, git: { diff: (...a) => container.git.diff(...a) }, log: { error: (o, m) => log.error(o, m) } }, store);
}
