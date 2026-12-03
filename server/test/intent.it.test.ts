import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import type { StructuredRequest } from '@devdigest/shared';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const FIXTURE = {
  summary: 'Adds rate limiting to public endpoints',
  in_scope: ['rate limiter'],
  out_of_scope: ['auth changes'],
  confidence: 'high',
  confidence_note: 'ok',
};

/** M3 intent endpoints against a real Postgres (the service logic itself is covered in intent-service.test.ts). */
d('M3 intent (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let prId: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'intent-repo', fullName: 'acme/intent-repo', clonePath: '/tmp/c' })
      .returning();
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId,
        repoId: repo!.id,
        number: 77,
        title: 'Add rate limiting',
        author: 'a',
        branch: 'f',
        base: 'main',
        headSha: 'sha-1',
        body: 'Adds rate limiting to the public API. Closes #471. See docs/plans/rl.md',
      })
      .returning();
    prId = pr!.id;
    await pg.handle.db.insert(t.prCommits).values({ prId, sha: 'c1', message: 'feat: limiter', author: 'a' });
  });
  afterAll(async () => {
    await pg?.stop();
  });

  function makeApp(llm = new MockLLMProvider('openai', { structuredBySchema: { Intent: FIXTURE } })) {
    const app = buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient({ filesAt: { 'docs/plans/rl.md': 'PLAN BODY' } }),
        github: new MockGitHubClient(),
        // review_intent defaults to openrouter; the mock serves every provider id.
        llm: { openai: llm, openrouter: llm, anthropic: llm },
      },
    });
    return { app, llm };
  }
  const calls = (llm: MockLLMProvider) => llm.calls.filter((c) => c.method === 'completeStructured');

  it('GET null → POST derives and stores → GET returns it; cost total accumulates; second POST is cached', async () => {
    const { app: appP, llm } = makeApp();
    const app = await appP;
    const url = `/pulls/${prId}/intent`;

    expect((await app.inject({ method: 'GET', url })).json()).toBeNull();

    const first = await app.inject({ method: 'POST', url });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      pr_id: prId,
      intent: FIXTURE.summary,
      head_sha: 'sha-1',
      stale: false,
      confidence: 'high',
    });
    const kinds = first.json().sources.map((s: { kind: string }) => s.kind);
    expect(kinds).toEqual(expect.arrayContaining(['title', 'description', 'issue', 'plan', 'commits']));
    const req = calls(llm)[0]!.req as StructuredRequest<unknown>;
    expect(req.requireParameters).toBe(true);

    await app.inject({ method: 'POST', url }); // cached
    expect(calls(llm)).toHaveLength(1);

    await app.inject({ method: 'POST', url, payload: { force: true } });
    expect(calls(llm)).toHaveLength(2);
    const [row] = await pg.handle.db.select().from(t.prIntent).where(eq(t.prIntent.prId, prId));
    expect(row!.costUsd).toBeCloseTo(0.001);
    expect(row!.costUsdTotal).toBeCloseTo(0.002);
  });

  it('GET reports stale after the PR head moves', async () => {
    const app = await makeApp().app;
    await pg.handle.db.update(t.pullRequests).set({ headSha: 'sha-2' }).where(eq(t.pullRequests.id, prId));
    expect((await app.inject({ method: 'GET', url: `/pulls/${prId}/intent` })).json().stale).toBe(true);
    await pg.handle.db.update(t.pullRequests).set({ headSha: 'sha-1' }).where(eq(t.pullRequests.id, prId));
  });

  it('unknown PR id → 404; invalid body → 422', async () => {
    const app = await makeApp().app;
    const missing = '00000000-0000-4000-8000-000000000000';
    expect((await app.inject({ method: 'GET', url: `/pulls/${missing}/intent` })).statusCode).toBe(404);
    const bad = await app.inject({ method: 'POST', url: `/pulls/${prId}/intent`, payload: { force: 'yes' } });
    expect(bad.statusCode).toBe(422);
  });

  it('classifier failure → 502', async () => {
    const failing = new MockLLMProvider('openai', {});
    failing.completeStructured = async () => {
      throw new Error('boom');
    };
    const app = await makeApp(failing).app;
    const res = await app.inject({ method: 'POST', url: `/pulls/${prId}/intent`, payload: { force: true } });
    expect(res.statusCode).toBe(502);
  });
});
