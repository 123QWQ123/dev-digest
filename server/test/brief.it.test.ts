/**
 * PR Brief (SPEC-04) over HTTP against a real Postgres: GET/POST /pulls/:id/brief.
 * The risk_brief feature model defaults to openai, so the model is mocked on `llm.openai`;
 * intent (openrouter) is mocked too so nothing reaches a real provider.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import type { PrBriefRecord, PrMeta, StructuredRequest, StructuredResult } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import {
  MockGitClient,
  MockGitHubClient,
  MockLLMProvider,
  MockProjectDocsSource,
  MockSecretsProvider,
} from '../src/adapters/mocks.js';
import { PullsRepository } from '../src/modules/pulls/repository.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const PATCH = '@@ -1,2 +1,4 @@\n a\n+b\n+c\n d';
const OUT = {
  summary: 'sum',
  risks: [{ kind: 'security', title: 'risk', explanation: 'e', severity: 'high', refs: [{ file: 'src/a.ts', start_line: 2, end_line: 3 }] }],
  review_focus: [{ file: 'src/a.ts', line: 2, reason: 'why' }],
};
const INTENT = { summary: 's', in_scope: [], out_of_scope: [], confidence: 'low', confidence_note: '' };

class FlakyLLM extends MockLLMProvider {
  fail = false;
  override async completeStructured<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    if (this.fail) {
      this.calls.push({ method: 'completeStructured', req });
      throw Object.assign(new Error('PROVIDER-TEXT-LEAK'), { details: { raw: 'RAW-LEAK' } });
    }
    return super.completeStructured(req);
  }
}

d('PR brief routes (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let repoId: string;
  let seq = 100;
  const cfg = (env = 'test') => loadConfig({ ...process.env, NODE_ENV: env } as NodeJS.ProcessEnv);
  const calls = (m: MockLLMProvider) => m.calls.filter((c) => c.method === 'completeStructured');

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'brief-repo', fullName: 'acme/brief-repo', clonePath: '/tmp/none' })
      .returning();
    repoId = repo!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  async function makePr(opts: { files?: number; filesCount?: number; headSha?: string; detailHeadSha?: string | null; workspace?: string } = {}) {
    const db = pg.handle.db;
    const [pr] = await db
      .insert(t.pullRequests)
      .values({
        workspaceId: opts.workspace ?? workspaceId,
        repoId,
        number: ++seq,
        title: 'Add a thing',
        author: 'a',
        branch: 'f',
        base: 'main',
        headSha: opts.headSha ?? 'head-1',
        detailHeadSha: opts.detailHeadSha === undefined ? 'head-1' : opts.detailHeadSha,
        filesCount: opts.filesCount ?? 2,
        body: 'A body long enough to be a description of the change.',
      })
      .returning();
    const n = opts.files ?? 2;
    const rows = [
      { prId: pr!.id, path: 'src/a.ts', additions: 2, deletions: 0, patch: PATCH },
      { prId: pr!.id, path: 'logo.png', additions: 0, deletions: 0, patch: null },
      ...Array.from({ length: Math.max(0, n - 2) }, (_, i) => ({
        prId: pr!.id, path: `src/gen/f${String(i).padStart(3, '0')}.ts`, additions: 1, deletions: 0, patch: PATCH,
      })),
    ];
    await db.insert(t.prFiles).values(rows);
    return pr!;
  }

  async function makeApp(llm: MockLLMProvider, env = 'test', extra: Record<string, unknown> = {}) {
    return buildApp({
      config: cfg(env),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient(),
        github: new MockGitHubClient(),
        docs: new MockProjectDocsSource(),
        llm: { openai: llm, openrouter: new MockLLMProvider('openai', { structuredBySchema: { Intent: INTENT } }) },
        ...extra,
      },
    });
  }
  const mock = () => new MockLLMProvider('openai', { structuredBySchema: { PrBrief: OUT } });
  const post = (app: Awaited<ReturnType<typeof makeApp>>, id: string) => app.inject({ method: 'POST', url: `/pulls/${id}/brief` });
  const get = (app: Awaited<ReturnType<typeof makeApp>>, id: string) => app.inject({ method: 'GET', url: `/pulls/${id}/brief` });

  it('AC-1: GET null before generation, stored brief after, no model call', async () => {
    const llm = mock();
    const app = await makeApp(llm);
    const pr = await makePr();
    const before = await get(app, pr.id);
    expect(before.statusCode).toBe(200);
    expect(before.json()).toBeNull();
    expect(llm.calls).toHaveLength(0);
    const gen = await post(app, pr.id);
    expect(gen.statusCode).toBe(200);
    const stored = (await get(app, pr.id)).json() as PrBriefRecord;
    expect(stored.summary).toBe('sum');
    expect(stored).not.toHaveProperty('cost_usd_total');
    expect(calls(llm)).toHaveLength(1);
    await app.close();
  });

  it('AC-2: GET/POST 404 for an unknown PR and a PR of another workspace', async () => {
    const llm = mock();
    const app = await makeApp(llm);
    const [other] = await pg.handle.db.insert(t.workspaces).values({ name: 'other-brief' }).returning();
    const foreign = await makePr({ workspace: other!.id });
    for (const id of ['00000000-0000-4000-8000-000000000000', foreign.id]) {
      expect((await get(app, id)).statusCode).toBe(404);
      expect((await post(app, id)).statusCode).toBe(404);
    }
    expect(llm.calls).toHaveLength(0);
    await app.close();
  });

  it('AC-3: POST stores the brief with the snapshot SHA + generated_at, replacing the earlier one', async () => {
    const app = await makeApp(mock());
    const pr = await makePr();
    const first = (await post(app, pr.id)).json() as PrBriefRecord;
    expect(first.head_sha).toBe('head-1');
    expect(Number.isNaN(Date.parse(first.generated_at))).toBe(false);
    await new Promise((r) => setTimeout(r, 5));
    const second = (await post(app, pr.id)).json() as PrBriefRecord;
    expect(second.generated_at > first.generated_at).toBe(true);
    const rows = await pg.handle.db.select().from(t.prBrief).where(eq(t.prBrief.prId, pr.id));
    expect(rows).toHaveLength(1);
    expect((await get(app, pr.id)).json()).toMatchObject({ generated_at: second.generated_at });
    await app.close();
  });

  it('AC-12/AC-47: a failed regeneration keeps the stored brief; the 502 has a fixed message and no details', async () => {
    const llm = new FlakyLLM('openai', { structuredBySchema: { PrBrief: OUT } });
    const app = await makeApp(llm);
    const pr = await makePr();
    const ok = (await post(app, pr.id)).json() as PrBriefRecord;
    llm.fail = true;
    const res = await post(app, pr.id);
    expect(res.statusCode).toBe(502);
    expect(res.json()).toEqual({ error: { code: 'brief_generation_failed', message: 'The brief model call failed' } });
    expect(res.body).not.toContain('LEAK');
    expect(((await get(app, pr.id)).json() as PrBriefRecord).generated_at).toBe(ok.generated_at);
    await app.close();
  });

  it('AC-13: no API key -> 422 llm_key_missing, model not called', async () => {
    const app = await buildApp({
      config: cfg(),
      db: pg.handle.db,
      overrides: { git: new MockGitClient(), github: new MockGitHubClient(), secrets: new MockSecretsProvider({}) },
    });
    const pr = await makePr();
    const res = await post(app, pr.id);
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('llm_key_missing');
    expect(await pg.handle.db.select().from(t.prBrief).where(eq(t.prBrief.prId, pr.id))).toHaveLength(0);
    await app.close();
  });

  it('AC-43: input too large -> 422 brief_input_too_large, no model call, previous brief kept', async () => {
    const llm = mock();
    const small = await makeApp(llm);
    const pr = await makePr();
    const prev = (await post(small, pr.id)).json() as PrBriefRecord;
    // the title is never trimmed, so an oversized title cannot fit even after all five steps
    await pg.handle.db.update(t.pullRequests).set({ title: 'x '.repeat(30_000) }).where(eq(t.pullRequests.id, pr.id));
    const before = calls(llm).length;
    const res = await post(small, pr.id);
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('brief_input_too_large');
    expect(calls(llm)).toHaveLength(before);
    expect(((await get(small, pr.id)).json() as PrBriefRecord).generated_at).toBe(prev.generated_at);
    await small.close();
  });

  it('AC-33: a 2nd POST while one runs -> 409 brief_in_progress, one model call', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const llm = new MockLLMProvider('openai', { structuredBySchema: { PrBrief: OUT }, gate });
    const app = await makeApp(llm);
    const pr = await makePr();
    const first = post(app, pr.id);
    try {
      await expect.poll(() => calls(llm).length).toBe(1);
      const second = await post(app, pr.id);
      expect(second.statusCode).toBe(409);
      expect(second.json().error.code).toBe('brief_in_progress');
      expect(calls(llm)).toHaveLength(1);
    } finally {
      release();
    }
    expect((await first).statusCode).toBe(200);
    await app.close();
  });

  it('AC-34: 10 POSTs over different PRs, the 11th -> 429 without a model call', async () => {
    // @fastify/rate-limit is only registered outside NODE_ENV=test; window reset is not asserted (no clock seam).
    const llm = mock();
    const app = await makeApp(llm, 'development');
    const prs = await Promise.all(Array.from({ length: 11 }, () => makePr()));
    const codes: number[] = [];
    for (const pr of prs) codes.push((await post(app, pr.id)).statusCode);
    expect(codes.slice(0, 10).every((c) => c === 200)).toBe(true);
    expect(codes[10]).toBe(429);
    expect(calls(llm)).toHaveLength(10);
    await app.close();
  });

  it('AC-35: model/tokens/cost stored; the PR list cost adds every generation', async () => {
    const app = await makeApp(mock());
    const pr = await makePr();
    const rec = (await post(app, pr.id)).json() as PrBriefRecord;
    expect(rec).toMatchObject({ provider: 'openai', model: 'gpt-4.1', tokens_in: 100, tokens_out: 50, cost_usd: 0.001 });
    await post(app, pr.id);
    const costs = await new PullsRepository(pg.handle.db).listBriefCosts(workspaceId, [pr.id]);
    expect(costs).toHaveLength(1);
    expect(costs[0]!.costUsd).toBeCloseTo(0.002);
    // another workspace never sees it
    const [other] = await pg.handle.db.insert(t.workspaces).values({ name: 'other-brief-cost' }).returning();
    expect(await new PullsRepository(pg.handle.db).listBriefCosts(other!.id, [pr.id])).toEqual([]);
    const list = await app.inject({ method: 'GET', url: `/repos/${repoId}/pulls` });
    const row = (list.json() as PrMeta[]).find((p) => p.id === pr.id);
    expect(row!.cost_usd).toBeCloseTo(0.002);
    await app.close();
  });

  it('AC-45: stored SHA = detail snapshot SHA; a list sync moving head_sha mid-generation does not change it', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const llm = new MockLLMProvider('openai', { structuredBySchema: { PrBrief: OUT }, gate });
    const app = await makeApp(llm);
    const pr = await makePr({ headSha: 'head-1', detailHeadSha: 'head-1' });
    const running = post(app, pr.id);
    try {
      await expect.poll(() => calls(llm).length).toBe(1);
      await pg.handle.db.update(t.pullRequests).set({ headSha: 'head-2' }).where(eq(t.pullRequests.id, pr.id));
    } finally {
      release();
    }
    const rec = (await running).json() as PrBriefRecord;
    expect(rec.head_sha).toBe('head-1');
    expect(((await get(app, pr.id)).json() as PrBriefRecord).head_sha).toBe('head-1');
    await app.close();
  });

  it('AC-46: more than 100 files are all read; rows < files_count -> file_snapshot incomplete', async () => {
    const llm = mock();
    const app = await makeApp(llm);
    const full = await makePr({ files: 250, filesCount: 250 });
    const rec = (await post(app, full.id)).json() as PrBriefRecord;
    expect(rec.file_snapshot).toEqual({ complete: true, files_read: 250, files_total: 250 });
    const partial = await makePr({ files: 120, filesCount: 3000 });
    const rec2 = (await post(app, partial.id)).json() as PrBriefRecord;
    expect(rec2.file_snapshot).toEqual({ complete: false, files_read: 120, files_total: 3000 });
    await app.close();
  });
});
