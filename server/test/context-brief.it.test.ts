import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { createBriefDocsResolver } from '../src/modules/context/index.js';
import { FsProjectDocsSource } from '../src/adapters/docs/index.js';
import { AgentsRepository } from '../src/modules/agents/repository.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type App = Awaited<ReturnType<typeof buildApp>>;

d('Brief docs resolver (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let clone: string;
  let app: App;
  let seq = 0;
  let resolve: ReturnType<typeof createBriefDocsResolver>;
  const config = loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

  beforeAll(async () => {
    pg = await startPg();
    ({ workspaceId } = await seed(pg.handle.db));
    clone = await mkdtemp(join(tmpdir(), 'ctx-brief-'));
    await mkdir(join(clone, 'specs'), { recursive: true });
    await mkdir(join(clone, 'docs'), { recursive: true });
    await writeFile(join(clone, 'specs/a.md'), '# A\nALPHA');
    await writeFile(join(clone, 'docs/b.md'), '# B\nBRAVO');
    await writeFile(join(clone, 'specs/c.md'), '# C\nCHARLIE');
    await writeFile(join(clone, 'docs/big.md'), '# Big\n' + 'BIG word '.repeat(2000));
    app = await buildApp({ config, db: pg.handle.db });
    resolve = createBriefDocsResolver({
      db: pg.handle.db,
      config,
      docs: new FsProjectDocsSource(),
      tokenizer: { count: (s: string) => s.length },
      agentsRepo: new AgentsRepository(pg.handle.db),
    } as unknown as Parameters<typeof createBriefDocsResolver>[0]);
  });
  afterAll(async () => {
    await app?.close();
    await pg?.stop();
    if (clone) await rm(clone, { recursive: true, force: true });
  });

  const json = async (method: 'GET' | 'PUT' | 'POST', url: string, payload?: unknown): Promise<Json> =>
    (await app.inject({ method, url, ...(payload ? { payload } : {}) })).json() as Json;
  const newAgent = async (): Promise<string> =>
    (await json('POST', '/agents', { name: `B ${++seq}`, provider: 'openai', model: 'gpt-4.1', system_prompt: 'x' })).id;
  const newSkill = async (): Promise<string> =>
    (await json('POST', '/skills', { name: `b-skill-${++seq}`, description: 'Use when testing.', type: 'rubric', body: '# s' })).id;
  const newRepo = async (): Promise<string> => {
    const n = ++seq;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: `br${n}`, fullName: `acme/br${n}`, clonePath: clone })
      .returning();
    return repo!.id;
  };
  const attach = (repoId: string, kind: 'agent' | 'skill', id: string, paths: string[]) =>
    app.inject({ method: 'PUT', url: `/repos/${repoId}/context/attachments/${kind}/${id}`, payload: { paths } });

  it('AC-8: enabled agents + effective skills, deduped, path order, no review budget', async () => {
    const repoId = await newRepo();
    const agent = await newAgent();
    const skill = await newSkill();
    await app.inject({ method: 'PUT', url: `/agents/${agent}/skills`, payload: { items: [{ skill_id: skill, enabled: true }] } });
    await attach(repoId, 'agent', agent, ['specs/c.md', 'docs/b.md']);
    await attach(repoId, 'skill', skill, ['docs/b.md', 'specs/a.md', 'docs/big.md']);
    await app.inject({ method: 'PUT', url: '/settings', payload: { project_context_budget: 10 } });

    const docs = await resolve(workspaceId, repoId);
    expect(docs.map((x) => x.path)).toEqual(['docs/b.md', 'docs/big.md', 'specs/a.md', 'specs/c.md']);
    expect(docs[0]!.text).toContain('BRAVO');
    expect(docs[1]!.text.length).toBeGreaterThan(10);
  });

  it('AC-8: disabled agent, unticked skill link and globally disabled skill are excluded', async () => {
    const repoId = await newRepo();
    const off = await newAgent();
    await attach(repoId, 'agent', off, ['specs/a.md']);
    await pg.handle.db.update(t.agents).set({ enabled: false }).where(eq(t.agents.id, off));

    const on = await newAgent();
    const unticked = await newSkill();
    const globallyOff = await newSkill();
    await app.inject({
      method: 'PUT',
      url: `/agents/${on}/skills`,
      payload: { items: [{ skill_id: unticked, enabled: false }, { skill_id: globallyOff, enabled: true }] },
    });
    await attach(repoId, 'skill', unticked, ['docs/b.md']);
    await attach(repoId, 'skill', globallyOff, ['specs/c.md']);
    await pg.handle.db.update(t.skills).set({ enabled: false }).where(eq(t.skills.id, globallyOff));

    expect(await resolve(workspaceId, repoId)).toEqual([]);
  });

  it('AC-8: a missing file is skipped and an unknown repo gives []', async () => {
    const repoId = await newRepo();
    const agent = await newAgent();
    await attach(repoId, 'agent', agent, ['specs/a.md']);
    await rm(join(clone, 'specs/a.md'));
    try {
      expect(await resolve(workspaceId, repoId)).toEqual([]);
    } finally {
      await writeFile(join(clone, 'specs/a.md'), '# A\nALPHA');
    }
    expect(await resolve(workspaceId, '00000000-0000-0000-0000-000000000000')).toEqual([]);
  });
});
