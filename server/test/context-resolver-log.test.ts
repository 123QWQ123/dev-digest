import { describe, it, expect } from 'vitest';
import { createBriefDocsResolver } from '../src/modules/context/index.js';

/** A pino-like logger: `warn` depends on `this`, so an unbound reference throws a TypeError. */
class ThisBoundLogger {
  warnings: string[] = [];
  warn(_obj: object, msg: string): void {
    this.warnings.push(msg);
  }
}

describe('context resolvers: logger binding', () => {
  it('R3-1: a docs failure is logged through a this-dependent logger and the brief resolver still returns []', async () => {
    const log = new ThisBoundLogger();
    const container = {
      db: {
        select: () => {
          throw new Error('db down');
        },
      },
      config: { projectContextRoots: ['docs'] },
      docs: {},
      tokenizer: {},
      agentsRepo: {},
    } as unknown as Parameters<typeof createBriefDocsResolver>[0];
    const resolve = createBriefDocsResolver(container, log);
    await expect(resolve('w1', 'r1')).resolves.toEqual([]);
    expect(log.warnings).toHaveLength(1);
  });
});
