import { PgDialect } from 'drizzle-orm/pg-core';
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

describe('PullsRepository.upsertFromGitHub', () => {
  it('R2-4: a list write keeps a newer detail head unless the list payload is newer', async () => {
    let conflictSet: Record<string, unknown> | undefined;
    const db = {
      insert: () => ({
        values: () => ({
          onConflictDoUpdate: async (cfg: { set: Record<string, unknown> }) => {
            conflictSet = cfg.set;
          },
        }),
      }),
    } as unknown as Db;
    await new PullsRepository(db).upsertFromGitHub('w1', 'r1', [
      { number: 1, title: 't', author: 'a', branch: 'b', base: 'main', head_sha: 'A', additions: 0, deletions: 0, files_count: 0, status: 'needs_review', opened_at: null, updated_at: null },
    ] as never);
    const { sql: text } = new PgDialect().sqlToQuery(conflictSet!.headSha as never);
    const flat = text.replace(/\s+/g, ' ').toLowerCase();
    // Keeps the stored head only for a stale payload: detail head differs from the list head and
    // the list's updated_at is not newer than the stored one. Otherwise the list head wins.
    expect(flat).toContain('"detail_head_sha" is not null');
    expect(flat).toContain('"detail_head_sha" <> excluded.head_sha');
    expect(flat).toContain('excluded.updated_at <= "pull_requests"."updated_at"');
    expect(flat).toMatch(/then "pull_requests"."head_sha" else excluded.head_sha end/i);
  });
});
