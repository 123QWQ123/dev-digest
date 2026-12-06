import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { BlastRadiusReport } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

/** GET /pulls/:id/blast against a real Postgres with a seeded repo-intel index. */
d('M4 blast radius (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let repoId: string;
  let prId: string;
  const llm = new MockLLMProvider('openai');

  const sym = (path: string, name: string, line = 1, endLine = 20, exported = true) => ({
    repoId,
    path,
    name,
    kind: 'function',
    line,
    endLine,
    exported,
  });

  beforeAll(async () => {
    pg = await startPg();
    const db = pg.handle.db;
    await seed(db);
    const [ws] = await db.select().from(t.workspaces);
    workspaceId = ws!.id;
    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'blast-repo', fullName: 'acme/blast-repo', clonePath: '/tmp/c' })
      .returning();
    repoId = repo!.id;
    const [pr] = await db
      .insert(t.pullRequests)
      .values({ workspaceId, repoId, number: 1, title: 'T', author: 'a', branch: 'f', base: 'main', headSha: 'head-1' })
      .returning();
    prId = pr!.id;
    // The PR changes src/ctx.ts only.
    await db.insert(t.prFiles).values({ prId, path: 'src/ctx.ts', additions: 3, deletions: 1 });

    await db.insert(t.repoIndexState).values({
      repoId,
      lastIndexedSha: 'indexed-sha',
      indexerVersion: 2,
      status: 'full',
      filesIndexed: 4,
    });
    await db.insert(t.symbols).values([
      sym('src/ctx.ts', 'getContext', 1, 20),
      sym('src/util.ts', 'helper', 1, 5),
      sym('src/routes/r1.ts', 'registerR1', 1, 30),
      sym('src/routes/r2.ts', 'registerR2', 1, 30),
    ]);
    await db.insert(t.fileRank).values(
      ['src/ctx.ts', 'src/util.ts', 'src/routes/r1.ts', 'src/routes/r2.ts'].map((filePath, i) => ({
        repoId,
        filePath,
        pagerank: 0.1,
        hotness: 0,
        rank: 0.5 - i * 0.1,
        percentile: 50,
      })),
    );
    await db.insert(t.references).values([
      // Real callers of the changed symbol.
      { repoId, fromPath: 'src/routes/r1.ts', toSymbol: 'getContext', line: 5, declFile: 'src/ctx.ts' },
      { repoId, fromPath: 'src/routes/r2.ts', toSymbol: 'getContext', line: 7, declFile: 'src/ctx.ts' },
      // DIRECTION: the changed file's OWN import of a helper (from_path = changed file) is not a caller.
      { repoId, fromPath: 'src/ctx.ts', toSymbol: 'helper', line: 2, declFile: 'src/util.ts' },
      // The declaring file is never its own caller (recursion / internal use).
      { repoId, fromPath: 'src/ctx.ts', toSymbol: 'getContext', line: 10, declFile: 'src/ctx.ts' },
      // Unresolved reference is never asserted as a caller.
      { repoId, fromPath: 'src/routes/r2.ts', toSymbol: 'getContext', line: 9, declFile: null },
    ]);
    await db.insert(t.fileFacts).values([
      { repoId, filePath: 'src/routes/r1.ts', endpoints: ['GET /agents'], crons: [] },
      { repoId, filePath: 'src/routes/r2.ts', endpoints: [], crons: ['0 * * * *'] },
    ]);
  });
  afterAll(async () => {
    await pg?.stop();
  });

  async function makeApp() {
    return buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient(),
        github: new MockGitHubClient(),
        llm: { openai: llm, openrouter: llm, anthropic: llm },
      },
    });
  }
  const get = async (id: string) => (await makeApp()).inject({ method: 'GET', url: `/pulls/${id}/blast` });

  it('full index: one group with both callers, the endpoint and a separate cron', async () => {
    const res = await get(prId);
    expect(res.statusCode).toBe(200);
    const body = BlastRadiusReport.parse(res.json());
    expect(body).toMatchObject({ degraded: false, reason: null, indexed_sha: 'indexed-sha' });
    expect(body.limits.depth).toBe(1);
    expect(body.downstream).toHaveLength(1);
    const g = body.downstream[0]!;
    expect(g).toMatchObject({ symbol: 'getContext', file: 'src/ctx.ts', truncated: false });
    expect(g.callers.map((c) => [c.file, c.name, c.line]).sort()).toEqual([
      ['src/routes/r1.ts', 'registerR1', 5],
      ['src/routes/r2.ts', 'registerR2', 7],
    ]);
    expect(g.endpoints_affected).toEqual(['GET /agents']);
    expect(g.crons_affected).toEqual(['0 * * * *']);
    expect(body.stats).toEqual({ symbols: 1, callers: 2, endpoints: 1, crons: 1, files: 1 });
  });

  it('direction: the changed file own imports and self-references are never callers', async () => {
    const body = BlastRadiusReport.parse((await get(prId)).json());
    const callerFiles = body.downstream.flatMap((g) => g.callers.map((c) => c.file));
    expect(callerFiles).not.toContain('src/ctx.ts');
    // `helper` lives in an unchanged file: it must not surface as a changed symbol / group either.
    expect(body.changed_symbols.map((s) => s.name)).toEqual(['getContext']);
    expect(body.downstream.map((g) => g.symbol)).not.toContain('helper');
  });

  it('404 for an unknown uuid and for another workspace; 422 for a non-uuid', async () => {
    expect((await get('00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    const [other] = await pg.handle.db.insert(t.workspaces).values({ name: 'other-blast' }).returning();
    const [foreign] = await pg.handle.db
      .insert(t.pullRequests)
      .values({ workspaceId: other!.id, repoId, number: 2, title: 'T', author: 'a', branch: 'f', base: 'main', headSha: 'h2' })
      .returning();
    expect((await get(foreign!.id)).statusCode).toBe(404);
    expect((await get('not-a-uuid')).statusCode).toBe(422);
  });

  it('partial index: data is still returned, flagged index_partial', async () => {
    await pg.handle.db.update(t.repoIndexState).set({ status: 'partial' }).where(eq(t.repoIndexState.repoId, repoId));
    const body = BlastRadiusReport.parse((await get(prId)).json());
    expect(body).toMatchObject({ degraded: true, reason: 'index_partial', indexed_sha: 'indexed-sha' });
    expect(body.downstream).toHaveLength(1);
  });

  it('never calls a model', () => {
    expect(llm.calls).toEqual([]);
  });
});
