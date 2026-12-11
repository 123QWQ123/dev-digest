import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { mkdtemp, mkdir, writeFile, rm, chmod, readFile, stat, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Project Context API (real Postgres, real fs adapter over a temp clone): listing, file read,
 * attachment sets for agents and skills, the effective view, edit-in-place saves, and the traversal / tenancy guards.
 */
d('Project Context API (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let clone: string;
  let repoId: string;
  let uncloned: string;
  let agentId: string;
  let skillId: string;

  beforeAll(async () => {
    pg = await startPg();
    ({ workspaceId } = await seed(pg.handle.db));
    clone = await mkdtemp(join(tmpdir(), 'ctx-clone-'));
    for (const dir of ['specs', 'docs/adr', 'insights', 'node_modules/x/docs']) {
      await mkdir(join(clone, dir), { recursive: true });
    }
    await writeFile(join(clone, 'specs/a.md'), '# Spec A\nAlpha text.');
    await writeFile(join(clone, 'docs/adr/b.md'), '# ADR B\n' + 'word '.repeat(200));
    await writeFile(join(clone, 'insights/c.md'), '# Insight C');
    await writeFile(join(clone, 'README.md'), '# not a context doc');
    await writeFile(join(clone, 'node_modules/x/docs/z.md'), '# vendored');

    const db = pg.handle.db;
    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'ctx', fullName: 'acme/ctx', clonePath: clone })
      .returning();
    repoId = repo!.id;
    const [bare] = await db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'bare', fullName: 'acme/bare' })
      .returning();
    uncloned = bare!.id;

    const app = await makeApp();
    agentId = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'Ctx Agent', provider: 'openai', model: 'gpt-4.1', system_prompt: 'x' },
      })
    ).json().id;
    skillId = (
      await app.inject({
        method: 'POST',
        url: '/skills',
        payload: { name: 'ctx-skill', description: 'Use when testing.', type: 'rubric', body: '# s' },
      })
    ).json().id;
  });

  afterAll(async () => {
    await pg?.stop();
    if (clone) await rm(clone, { recursive: true, force: true });
  });

  function makeApp() {
    return buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
    });
  }

  const attUrl = (kind: string, id: string, repo = repoId) => `/repos/${repo}/context/attachments/${kind}/${id}`;
  const put = (app: Awaited<ReturnType<typeof makeApp>>, kind: string, id: string, paths: string[]) =>
    app.inject({ method: 'PUT', url: attUrl(kind, id), payload: { paths } });

  it('AC-1: GET /repos/:id/context lists path, size, tokens, type sorted by path', async () => {
    const app = await makeApp();
    const res = await app.inject({ method: 'GET', url: `/repos/${repoId}/context` });
    expect(res.statusCode).toBe(200);
    const docs = res.json() as Json[];
    expect(docs.map((x) => x.path)).toEqual(['docs/adr/b.md', 'insights/c.md', 'specs/a.md']);
    for (const x of docs) {
      expect(x.size).toBeGreaterThan(0);
      expect(x.tokens).toBeGreaterThan(0);
      expect(x.content).toBeUndefined();
    }
  });

  it('AC-2: type is the nearest specs/docs/insights ancestor', async () => {
    const docs = (await (await makeApp()).inject({ method: 'GET', url: `/repos/${repoId}/context` })).json() as Json[];
    expect(Object.fromEntries(docs.map((x) => [x.path, x.type]))).toEqual({
      'docs/adr/b.md': 'docs',
      'insights/c.md': 'insights',
      'specs/a.md': 'specs',
    });
  });

  it('AC-4: GET /repos/:id/context/file returns full text', async () => {
    const res = await (await makeApp()).inject({ method: 'GET', url: `/repos/${repoId}/context/file?path=specs/a.md` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ path: 'specs/a.md', content: '# Spec A\nAlpha text.', type: 'specs' });
    expect(res.json().tokens).toBeGreaterThan(0);
  });

  it('GET file: traversal, absolute, non-listed and vendored paths → 400', async () => {
    const app = await makeApp();
    for (const p of ['../../etc/passwd', '/abs.md', 'README.md', 'node_modules/x/docs/z.md', 'specs/missing.md',
      'docs/../README.md', 'docs/./adr/b.md', 'docs//adr/b.md', 'specs/../docs/adr/b.md']) {
      const res = await app.inject({ method: 'GET', url: `/repos/${repoId}/context/file?path=${encodeURIComponent(p)}` });
      expect(res.statusCode, p).toBe(400);
    }
    const res = await app.inject({ method: 'GET', url: `/repos/${repoId}/context/file` });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
  });

  it('GET list/file/attachments for an unknown repo → 404', async () => {
    const app = await makeApp();
    const ghost = '00000000-0000-4000-8000-000000000000';
    expect((await app.inject({ method: 'GET', url: `/repos/${ghost}/context` })).statusCode).toBe(404);
  });

  it('AC-5: repo without clone → 422 repo_not_cloned', async () => {
    const app = await makeApp();
    const res = await app.inject({ method: 'GET', url: `/repos/${uncloned}/context` });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('repo_not_cloned');
    const att = await app.inject({ method: 'GET', url: attUrl('agent', agentId, uncloned) });
    expect(att.statusCode).toBe(422);
  });

  it('AC-6: PUT agent attachments then GET returns the same ordered set', async () => {
    const app = await makeApp();
    const paths = ['specs/a.md', 'docs/adr/b.md'];
    const res = await put(app, 'agent', agentId, paths);
    expect(res.statusCode).toBe(200);
    const get = (await app.inject({ method: 'GET', url: attUrl('agent', agentId) })).json();
    expect(get.items.map((i: Json) => i.path)).toEqual(paths);
    expect(get.owner).toMatchObject({ kind: 'agent', id: agentId, name: 'Ctx Agent' });
    expect(get.items[0]).toMatchObject({ missing: false, type: 'specs' });
    expect(get.total_tokens).toBe(get.items[0].tokens + get.items[1].tokens);
  });

  it('AC-8: saved order is the PUT order', async () => {
    const app = await makeApp();
    await put(app, 'agent', agentId, ['docs/adr/b.md', 'insights/c.md', 'specs/a.md']);
    const get = (await app.inject({ method: 'GET', url: attUrl('agent', agentId) })).json();
    expect(get.items.map((i: Json) => i.path)).toEqual(['docs/adr/b.md', 'insights/c.md', 'specs/a.md']);
    await put(app, 'agent', agentId, ['specs/a.md', 'docs/adr/b.md']);
  });

  it('AC-3: list carries attached_to names for this repo', async () => {
    const app = await makeApp();
    await put(app, 'skill', skillId, ['specs/a.md']);
    const docs = (await app.inject({ method: 'GET', url: `/repos/${repoId}/context` })).json() as Json[];
    const a = docs.find((x) => x.path === 'specs/a.md')!;
    expect(a.attached_to.map((o: Json) => [o.kind, o.name]).sort()).toEqual([
      ['agent', 'Ctx Agent'],
      ['skill', 'ctx-skill'],
    ]);
    expect(docs.find((x) => x.path === 'insights/c.md')!.attached_to).toEqual([]);
  });

  it('AC-7: PUT skill attachments does not bump skill version', async () => {
    const app = await makeApp();
    const before = (await app.inject({ method: 'GET', url: `/skills/${skillId}` })).json().version;
    const res = await put(app, 'skill', skillId, ['specs/a.md', 'insights/c.md']);
    expect(res.statusCode).toBe(200);
    const after = (await app.inject({ method: 'GET', url: `/skills/${skillId}` })).json().version;
    expect(after).toBe(before);
  });

  it('PUT: a path outside the listing → 400; duplicate paths → 400; unknown owner → 404', async () => {
    const app = await makeApp();
    expect((await put(app, 'agent', agentId, ['README.md'])).statusCode).toBe(400);
    expect((await put(app, 'agent', agentId, ['../../etc/passwd'])).statusCode).toBe(400);
    expect((await put(app, 'agent', agentId, ['specs/a.md', 'specs/a.md'])).statusCode).toBe(400);
    const ghost = '00000000-0000-4000-8000-000000000000';
    expect((await put(app, 'agent', ghost, ['specs/a.md'])).statusCode).toBe(404);
    expect((await put(app, 'skill', ghost, [])).statusCode).toBe(404);
  });

  it("PUT: another workspace's skill → 404", async () => {
    const db = pg.handle.db;
    const [ws2] = await db.insert(t.workspaces).values({ name: 'other' }).returning();
    const [foreign] = await db
      .insert(t.skills)
      .values({ workspaceId: ws2!.id, name: 'foreign', description: 'd', type: 'rubric', source: 'manual', body: 'b' })
      .returning();
    const res = await put(await makeApp(), 'skill', foreign!.id, ['specs/a.md']);
    expect(res.statusCode).toBe(404);
  });

  it('AC-10 (rev 6): the attachment view has no budget; every readable effective doc is included', async () => {
    const app = await makeApp();
    await put(app, 'agent', agentId, ['specs/a.md', 'docs/adr/b.md']);
    const set = (await app.inject({ method: 'GET', url: attUrl('agent', agentId) })).json();
    expect(set).not.toHaveProperty('budget');
    expect(set.effective.map((e: Json) => [e.path, e.status])).toEqual([
      ['specs/a.md', 'included'],
      ['docs/adr/b.md', 'included'],
    ]);
  });

  it('SPEC-05 AC-25: PUT /context/file writes the text to the clone and returns the new token count', async () => {
    const app = await makeApp();
    await writeFile(join(clone, 'specs/editable.md'), '# old');
    const res = await app.inject({
      method: 'PUT',
      url: `/repos/${repoId}/context/file`,
      payload: { path: 'specs/editable.md', content: '# new text\nwith a second line' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ path: 'specs/editable.md', type: 'specs', content: '# new text\nwith a second line' });
    expect(res.json().tokens).toBeGreaterThan(0);
    expect(await readFile(join(clone, 'specs/editable.md'), 'utf8')).toBe('# new text\nwith a second line');
    const read = await app.inject({ method: 'GET', url: `/repos/${repoId}/context/file?path=specs/editable.md` });
    expect(read.json().content).toBe('# new text\nwith a second line');
  });

  it('SPEC-05 AC-25: PUT /context/file refuses paths outside the listing, new files and symlinks (400), clone untouched', async () => {
    const app = await makeApp();
    const save = (path: string) =>
      app.inject({ method: 'PUT', url: `/repos/${repoId}/context/file`, payload: { path, content: 'PWNED' } });
    for (const bad of ['../outside.md', '/etc/passwd', 'specs/../README.md', 'README.md', 'specs/not-there.md', 'specs/a.txt']) {
      const res = await save(bad);
      expect(res.statusCode, bad).toBe(400);
      expect(res.json().error.code, bad).toBe('invalid_path');
    }
    await expect(stat(join(clone, 'specs/not-there.md'))).rejects.toThrow();
    const outside = join(clone, '..', `ctx-outside-${Date.now()}.md`);
    await writeFile(outside, 'secret');
    await symlink(outside, join(clone, 'specs/link-out.md'));
    try {
      expect((await save('specs/link-out.md')).statusCode).toBe(400);
      expect(await readFile(outside, 'utf8')).toBe('secret');
    } finally {
      await rm(join(clone, 'specs/link-out.md'), { force: true });
      await rm(outside, { force: true });
    }
  });

  it('SPEC-05 AC-25: PUT /context/file rejects a NUL byte (400) and an unknown repo (404)', async () => {
    const app = await makeApp();
    const nul = await app.inject({ method: 'PUT', url: `/repos/${repoId}/context/file`, payload: { path: 'specs/a.md', content: 'a\u0000b' } });
    expect(nul.statusCode).toBe(400);
    expect(nul.json().error.code).toBe('invalid_content');
    const unknown = await app.inject({
      method: 'PUT',
      url: '/repos/11111111-1111-4111-8111-111111111111/context/file',
      payload: { path: 'specs/a.md', content: 'x' },
    });
    expect(unknown.statusCode).toBe(404);
  });

  it('AC-11: attached path gone from clone → missing, 0 tokens; PUT keeps it', async () => {
    const app = await makeApp();
    await writeFile(join(clone, 'specs/temp.md'), '# temp doc');
    await put(app, 'agent', agentId, ['specs/a.md', 'specs/temp.md']);
    await rm(join(clone, 'specs/temp.md'));
    const set = (await app.inject({ method: 'GET', url: attUrl('agent', agentId) })).json();
    const gone = set.items.find((i: Json) => i.path === 'specs/temp.md');
    expect(gone).toMatchObject({ missing: true, tokens: 0, type: null });
    expect(set.total_tokens).toBe(set.items.find((i: Json) => i.path === 'specs/a.md').tokens);
    expect(set.effective.find((e: Json) => e.path === 'specs/temp.md').status).toBe('missing');
    const again = await put(app, 'agent', agentId, ['specs/temp.md', 'specs/a.md']);
    expect(again.statusCode).toBe(200);
    expect(again.json().items.map((i: Json) => i.path)).toEqual(['specs/temp.md', 'specs/a.md']);
    // A path never attached and not in the listing is still refused.
    expect((await put(app, 'agent', agentId, ['specs/never.md'])).statusCode).toBe(400);
    await put(app, 'agent', agentId, ['specs/a.md']);
  });

  it('R1-1: overlapping PUTs for one owner never 500 and leave exactly the set of one PUT', async () => {
    const app = await makeApp();
    const sets = [
      ['specs/a.md', 'docs/adr/b.md', 'insights/c.md'],
      ['insights/c.md', 'specs/a.md'],
      ['docs/adr/b.md'],
      ['insights/c.md', 'docs/adr/b.md', 'specs/a.md'],
    ];
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => put(app, 'agent', agentId, sets[i % sets.length]!)));
    expect(results.map((r) => r.statusCode)).toEqual(Array(12).fill(200));
    const final = (await app.inject({ method: 'GET', url: attUrl('agent', agentId) })).json();
    const got = final.items.map((i: Json) => i.path);
    expect(sets).toContainEqual(got);
    await put(app, 'agent', agentId, ['specs/a.md']);
  });

  it('R2-6: each concurrent PUT response reflects exactly the set that request saved', async () => {
    const app = await makeApp();
    const sets = [['specs/a.md', 'docs/adr/b.md'], ['insights/c.md'], ['docs/adr/b.md', 'specs/a.md', 'insights/c.md'], ['specs/a.md']];
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => put(app, 'agent', agentId, sets[i % sets.length]!)));
    results.forEach((r, i) => {
      expect(r.statusCode).toBe(200);
      expect(r.json().items.map((x: Json) => x.path)).toEqual(sets[i % sets.length]);
    });
    await put(app, 'agent', agentId, ['specs/a.md']);
  });

  it('R1-2 / R1-4: unreadable docs are listed with 0 tokens but missing in the attachment view; an unreadable subfolder is skipped', async () => {
    const app = await makeApp();
    await writeFile(join(clone, 'specs/big.md'), 'x'.repeat(3 * 1024 * 1024));
    await writeFile(join(clone, 'specs/bad.md'), Buffer.from([0x23, 0x20, 0xc3, 0x28]));
    await mkdir(join(clone, 'docs/locked'), { recursive: true });
    await chmod(join(clone, 'docs/locked'), 0o000);
    try {
      const docs = (await app.inject({ method: 'GET', url: `/repos/${repoId}/context` })).json() as Json[];
      expect(docs.find((x) => x.path === 'specs/big.md')).toMatchObject({ tokens: 0 });
      expect(docs.find((x) => x.path === 'specs/bad.md')).toMatchObject({ tokens: 0 });
      const res = await put(app, 'agent', agentId, ['specs/a.md', 'specs/big.md', 'specs/bad.md']);
      expect(res.statusCode).toBe(200);
      const set = res.json();
      const tokA = set.items.find((i: Json) => i.path === 'specs/a.md').tokens;
      for (const p of ['specs/big.md', 'specs/bad.md']) {
        expect(set.items.find((i: Json) => i.path === p)).toMatchObject({ missing: true, tokens: 0 });
        expect(set.effective.find((e: Json) => e.path === p).status).toBe('missing');
      }
      expect(set.total_tokens).toBe(tokA);
      const file = await app.inject({ method: 'GET', url: `/repos/${repoId}/context/file?path=specs/big.md` });
      expect(file.statusCode).toBe(422);
    } finally {
      await put(app, 'agent', agentId, ['specs/a.md']);
      await chmod(join(clone, 'docs/locked'), 0o755);
      await rm(join(clone, 'docs/locked'), { recursive: true, force: true });
      await rm(join(clone, 'specs/big.md'));
      await rm(join(clone, 'specs/bad.md'));
    }
  });

  it('cascade on delete: deleting the agent removes its attachment rows', async () => {
    const app = await makeApp();
    const agent = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'Doomed', provider: 'openai', model: 'gpt-4.1', system_prompt: 'x' },
      })
    ).json();
    await put(app, 'agent', agent.id, ['specs/a.md']);
    const rows = () => pg.handle.db.select().from(t.projectContextAttachments).where(eq(t.projectContextAttachments.agentId, agent.id));
    expect(await rows()).toHaveLength(1);
    expect((await app.inject({ method: 'DELETE', url: `/agents/${agent.id}` })).statusCode).toBeLessThan(300);
    expect(await rows()).toHaveLength(0);
  });

  // ---- SPEC-05: reindex + sync state -----------------------------------------

  const RESYNC_KIND = 'repo-intel-resync';
  const makeSyncApp = () =>
    buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: { git: new MockGitClient({ head: 'old0000', syncedHead: 'new1111222' }) },
    });
  let repoSeq = 0;
  async function newRepo(cloned = true): Promise<string> {
    repoSeq += 1;
    const [row] = await pg.handle.db
      .insert(t.repos)
      .values({
        workspaceId,
        owner: 'acme',
        name: `sync${repoSeq}`,
        fullName: `acme/sync${repoSeq}`,
        clonePath: cloned ? clone : null,
      })
      .returning();
    return row!.id;
  }
  const insertJob = async (repo: string, status: 'queued' | 'running' | 'done') => {
    const [job] = await pg.handle.db
      .insert(t.jobs)
      .values({ workspaceId, kind: RESYNC_KIND, payload: { repoId: repo }, status })
      .returning();
    return job!.id;
  };

  it('AC-12: GET /repos/:id/context/sync is all nulls for a repo with no recorded sync, 404 for an unknown repo', async () => {
    const app = await makeSyncApp();
    const id = await newRepo();
    const res = await app.inject({ method: 'GET', url: `/repos/${id}/context/sync` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ last_synced_at: null, last_synced_sha: null, job: null });
    const bare = await app.inject({ method: 'GET', url: `/repos/${await newRepo(false)}/context/sync` });
    expect(bare.statusCode).toBe(200);
    const unknown = await app.inject({
      method: 'GET',
      url: '/repos/00000000-0000-4000-8000-000000000000/context/sync',
    });
    expect(unknown.statusCode).toBe(404);
  });

  it('AC-13: POST /repos/:id/context/reindex enqueues the resync job and answers 202 { job_id }', async () => {
    const app = await makeSyncApp();
    const id = await newRepo();
    const res = await app.inject({ method: 'POST', url: `/repos/${id}/context/reindex` });
    expect(res.statusCode).toBe(202);
    const body = res.json() as Json;
    expect(body.job_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.joined).toBe(false);
    await app.container.jobs.onIdle();
    const [job] = await pg.handle.db.select().from(t.jobs).where(eq(t.jobs.id, body.job_id));
    expect(job).toMatchObject({ kind: RESYNC_KIND, payload: { repoId: id } });
  });

  it('AC-22: after the reindex job completes, GET …/context/sync shows the new sync', async () => {
    const app = await makeSyncApp();
    const id = await newRepo();
    const { job_id } = (await app.inject({ method: 'POST', url: `/repos/${id}/context/reindex` })).json() as Json;
    await app.container.jobs.onIdle();
    const res = (await app.inject({ method: 'GET', url: `/repos/${id}/context/sync` })).json() as Json;
    expect(res.last_synced_sha).toBe('new1111222');
    expect(Number.isNaN(Date.parse(res.last_synced_at))).toBe(false);
    expect(res.job).toMatchObject({ id: job_id, status: 'done' });
    expect(res.job.finished_at).not.toBeNull();
  });

  it('AC-16: reindex on an uncloned repo → 422 repo_not_cloned; unknown repo → 404', async () => {
    const app = await makeSyncApp();
    const res = await app.inject({ method: 'POST', url: `/repos/${await newRepo(false)}/context/reindex` });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('repo_not_cloned');
    const unknown = await app.inject({
      method: 'POST',
      url: '/repos/00000000-0000-4000-8000-000000000000/context/reindex',
    });
    expect(unknown.statusCode).toBe(404);
  });

  it('AC-17: reindex while a /resync job is running returns that job id', async () => {
    const app = await makeSyncApp();
    const id = await newRepo();
    const running = await insertJob(id, 'running');
    const res = await app.inject({ method: 'POST', url: `/repos/${id}/context/reindex` });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toEqual({ job_id: running, joined: true });
    const jobs = await pg.handle.db.select().from(t.jobs).where(eq(t.jobs.kind, RESYNC_KIND));
    expect(jobs.filter((j) => (j.payload as Json).repoId === id)).toHaveLength(1);
  });

  it('AC-23: a second reindex within 30 s after the job ended → 429 reindex_throttled { retry_after_s }', async () => {
    const app = await makeSyncApp();
    const id = await newRepo();
    expect((await app.inject({ method: 'POST', url: `/repos/${id}/context/reindex` })).statusCode).toBe(202);
    await app.container.jobs.onIdle();
    const res = await app.inject({ method: 'POST', url: `/repos/${id}/context/reindex` });
    expect(res.statusCode).toBe(429);
    const err = res.json().error as Json;
    expect(err.code).toBe('reindex_throttled');
    expect(err.details.retry_after_s).toBeGreaterThan(0);
    expect(err.details.retry_after_s).toBeLessThanOrEqual(30);
    expect(res.headers['retry-after']).toBe(String(err.details.retry_after_s));
  });

  it('AC-24: GET …/context/sync reports the queued/running job', async () => {
    const app = await makeSyncApp();
    const id = await newRepo();
    const running = await insertJob(id, 'running');
    const res = (await app.inject({ method: 'GET', url: `/repos/${id}/context/sync` })).json() as Json;
    expect(res.job).toEqual({ id: running, status: 'running', finished_at: null });
  });
});
