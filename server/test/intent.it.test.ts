import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import type { SecretsProvider, StructuredRequest, StructuredResult } from '@devdigest/shared';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const FIXTURE = {
  summary: 'Adds rate limiting to public endpoints',
  in_scope: ['rate limiter'],
  out_of_scope: ['auth changes'],
  confidence: 'high',
  confidence_note: 'ok',
};

/** Holds every structured call until release() — to make two derivations overlap. */
class GatedLLM extends MockLLMProvider {
  private waiters: Array<() => void> = [];
  get parked() {
    return this.waiters.length;
  }
  release() {
    for (const w of this.waiters.splice(0)) w();
  }
  override async completeStructured<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    await new Promise<void>((r) => this.waiters.push(r));
    return super.completeStructured(req);
  }
}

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

  it('two concurrent force POSTs → the second is 409, a plain POST joins the in-flight one', async () => {
    const llm = new GatedLLM('openai', { structuredBySchema: { Intent: FIXTURE } });
    const app = await makeApp(llm).app;
    const url = `/pulls/${prId}/intent`;
    const first = app.inject({ method: 'POST', url, payload: { force: true } });
    // The in-flight map is module-level: always release, or later tests would see 409.
    try {
      // wait until the first derivation is parked inside the classifier call
      for (let i = 0; i < 300 && llm.parked === 0; i++) await new Promise((r) => setTimeout(r, 10));
      expect(llm.parked).toBe(1);

      const second = await app.inject({ method: 'POST', url, payload: { force: true } });
      expect(second.statusCode).toBe(409);
    } catch (e) {
      llm.release();
      await first;
      throw e;
    }
    const joined = app.inject({ method: 'POST', url });
    await new Promise((r) => setTimeout(r, 20));
    llm.release();
    const [a, b] = await Promise.all([first, joined]);
    expect(a.statusCode).toBe(200);
    expect(b.statusCode).toBe(200);
    expect(b.json().derived_at).toBe(a.json().derived_at);
    expect(calls(llm)).toHaveLength(1);
  });

  it('no key for the intent provider → 422 llm_key_missing naming the provider', async () => {
    // No llm overrides and an empty secrets store: the container must refuse, never reach a network.
    const secrets: SecretsProvider = { get: async () => undefined };
    const app = await buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: { secrets, git: new MockGitClient(), github: new MockGitHubClient() },
    });
    const res = await app.inject({ method: 'POST', url: `/pulls/${prId}/intent`, payload: { force: true } });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toMatchObject({ code: 'llm_key_missing', details: { provider: 'openrouter' } });
  });

  it('PR of another workspace → 404 on GET and POST, and no classifier call', async () => {
    const { app: appP, llm } = makeApp();
    const app = await appP;
    const [ws] = await pg.handle.db.insert(t.workspaces).values({ name: 'other-intent' }).returning();
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: ws!.id, owner: 'x', name: 'y', fullName: 'x/y' })
      .returning();
    const [foreign] = await pg.handle.db
      .insert(t.pullRequests)
      .values({ workspaceId: ws!.id, repoId: repo!.id, number: 1, title: 't', author: 'a', branch: 'b', base: 'main', headSha: 's' })
      .returning();
    const url = `/pulls/${foreign!.id}/intent`;
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url, payload: { force: true } })).statusCode).toBe(404);
    expect(calls(llm)).toHaveLength(0);
  });

  it('stored row and response carry refs and counts only — no description, issue or plan text', async () => {
    const app = await makeApp().app;
    const res = await app.inject({ method: 'POST', url: `/pulls/${prId}/intent`, payload: { force: true } });
    expect(res.statusCode).toBe(200);
    const [row] = await pg.handle.db.select().from(t.prIntent).where(eq(t.prIntent.prId, prId));
    const blob = JSON.stringify([row!.sources, row!.promptTokens, res.json().sources]);
    expect(blob).toContain('docs/plans/rl.md'); // the ref is kept…
    expect(blob).not.toContain('PLAN BODY'); // …the plan text is not
    expect(blob).not.toContain('Adds rate limiting to the public API');
    expect(blob).not.toContain('feat: limiter');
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
