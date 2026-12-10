import { describe, it, expect } from 'vitest';
import type { PrDetail } from '@devdigest/shared';
import { PullsRepository } from '../src/modules/pulls/repository.js';
import type { Db } from '../src/db/client.js';

describe('PullsRepository.replaceDetail', () => {
  it('R1-3: moves the current head_sha together with detail_head_sha', async () => {
    const sets: Array<Record<string, unknown>> = [];
    const tx = {
      delete: () => ({ where: async () => undefined }),
      insert: () => ({ values: async () => undefined }),
      update: () => ({
        set: (values: Record<string, unknown>) => {
          sets.push(values);
          return { where: async () => undefined };
        },
      }),
    };
    const db = { transaction: async (fn: (t: typeof tx) => Promise<void>) => fn(tx) } as unknown as Db;
    const detail = {
      head_sha: 'new-sha',
      body: null,
      additions: 1,
      deletions: 0,
      files_count: 0,
      files: [],
      commits: [],
    } as unknown as PrDetail;

    await new PullsRepository(db).replaceDetail('pr-1', detail);

    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ detailHeadSha: 'new-sha', headSha: 'new-sha' });
  });
});
