import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { waitForPrRuns } from './helpers/runs.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import type { Review } from '@devdigest/shared';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type App = Awaited<ReturnType<typeof buildApp>>;

const DIFF = `diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,1 +1,2 @@
 export const a = 1;
+export const b = 2;`;

const EMPTY_REVIEW: Review = { verdict: 'approve', summary: 'ok', score: 100, findings: [] };

/** Project Context at run time: injection, order, budget, trace metadata (real Postgres + fs adapter). */
d('Project Context in review runs (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let clone: string;
  let app: App;
  let seq = 0;
  let lastRunId = '';

  beforeAll(async () => {
    pg = await startPg();
    ({ workspaceId } = await seed(pg.handle.db));
    clone = await mkdtemp(join(tmpdir(), 'ctx-run-'));
    await mkdir(join(clone, 'specs'), { recursive: true });
    await mkdir(join(clone, 'docs'), { recursive: true });
    await writeFile(join(clone, 'specs/a.md'), '# Spec A\nALPHA-MARKER');
    await writeFile(join(clone, 'docs/b.md'), '# Doc B\nBRAVO-MARKER');
    await writeFile(join(clone, 'specs/c.md'), '# Spec C\nCHARLIE-MARKER');
    await writeFile(join(clone, 'docs/big.md'), '# Big\n' + 'BIG-MARKER word '.repeat(400));
    app = await buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient({ diff: DIFF }),
        github: new MockGitHubClient(),
        // review_intent defaults to openrouter: mock it so a review never reaches a real provider.
        llm: {
          openai: new MockLLMProvider('openai', { structured: EMPTY_REVIEW }),
          openrouter: new MockLLMProvider('openai', {
            structuredBySchema: {
              Intent: { summary: 's', in_scope: [], out_of_scope: [], confidence: 'low', confidence_note: '' },
            },
          }),
        },
      },
    });
  });

  afterAll(async () => {
    await app?.close();
    await pg?.stop();
    if (clone) await rm(clone, { recursive: true, force: true });
  });

  const json = async (method: 'GET' | 'PUT' | 'POST', url: string, payload?: unknown): Promise<Json> =>
    (await app.inject({ method, url, ...(payload ? { payload } : {}) })).json() as Json;

  const newAgent = async (): Promise<string> =>
    (await json('POST', '/agents', { name: `Ctx ${++seq}`, provider: 'openai', model: 'gpt-4.1', system_prompt: 'x' })).id;

  const newSkill = async (): Promise<string> =>
    (await json('POST', '/skills', { name: `ctx-skill-${++seq}`, description: 'Use when testing.', type: 'rubric', body: '# s' })).id;

  const newRepo = async (): Promise<string> => {
    const n = ++seq;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: `r${n}`, fullName: `acme/r${n}`, clonePath: clone })
      .returning();
    return repo!.id;
  };

  const attach = (repoId: string, kind: 'agent' | 'skill', id: string, paths: string[]) =>
    app.inject({ method: 'PUT', url: `/repos/${repoId}/context/attachments/${kind}/${id}`, payload: { paths } });

  const setBudget = (n: number) => app.inject({ method: 'PUT', url: '/settings', payload: { project_context_budget: n } });

  /** Review a fresh PR of `repoId` with `agentId`; returns the run's trace. */
  async function review(repoId: string, agentId: string): Promise<Json> {
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({ workspaceId, repoId, number: ++seq, title: 't', author: 'a', branch: 'f', base: 'main', headSha: 'abc', status: 'needs_review' })
      .returning();
    await pg.handle.db.insert(t.prFiles).values({
      prId: pr!.id,
      path: 'src/a.ts',
      additions: 1,
      deletions: 0,
      patch: '@@ -1,1 +1,2 @@\n export const a = 1;\n+export const b = 2;',
    });
    const res = await app.inject({ method: 'POST', url: `/pulls/${pr!.id}/review`, payload: { agentId } });
    const runId: string = res.json().runs[0].run_id;
    lastRunId = runId;
    const [run] = await waitForPrRuns(pg.handle.db, pr!.id, { expected: 1 });
    expect(run!.status).toBe('done');
    return json('GET', `/runs/${runId}/trace`);
  }

  it('AC-12, AC-23: Project context holds docs in effective order (agent, then skills, dedup), grouped by type', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    const skillId = await newSkill();
    await app.inject({ method: 'PUT', url: `/agents/${agentId}/skills`, payload: { items: [{ skill_id: skillId, enabled: true }] } });
    await attach(repoId, 'agent', agentId, ['specs/a.md', 'docs/b.md']);
    await attach(repoId, 'skill', skillId, ['docs/b.md', 'specs/c.md']);

    const trace = await review(repoId, agentId);
    const user: string = trace.prompt_assembly.user;
    expect(user).toContain('## Project context');
    const at = (m: string) => user.indexOf(m);
    // Effective order a (specs), b (docs), c (specs) → groups by first appearance: specs a, c; then docs b.
    expect(at('ALPHA-MARKER')).toBeGreaterThan(at('### specs'));
    expect(at('ALPHA-MARKER')).toBeLessThan(at('CHARLIE-MARKER'));
    expect(at('CHARLIE-MARKER')).toBeLessThan(at('### docs'));
    expect(at('### docs')).toBeLessThan(at('BRAVO-MARKER'));
    expect(user.match(/BRAVO-MARKER/g)).toHaveLength(1);
    expect(trace.specs_read).toEqual(['specs/a.md', 'docs/b.md', 'specs/c.md']);
    expect(trace.prompt_tokens.specs).toBeGreaterThan(0);
  });

  it('AC-15: trace user prompt contains <untrusted source="specs/a.md">', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    await attach(repoId, 'agent', agentId, ['specs/a.md']);
    const trace = await review(repoId, agentId);
    expect(trace.prompt_assembly.user).toContain('<untrusted source="specs/a.md">\n# Spec A\nALPHA-MARKER\n</untrusted>');
  });

  it('AC-17: trace prompt_assembly.project_context lists path, source, tokens, status', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    const skillId = await newSkill();
    await app.inject({ method: 'PUT', url: `/agents/${agentId}/skills`, payload: { items: [{ skill_id: skillId, enabled: true }] } });
    await attach(repoId, 'agent', agentId, ['specs/a.md']);
    await attach(repoId, 'skill', skillId, ['specs/c.md']);
    const skillName = (await json('GET', `/skills/${skillId}`)).name;
    const trace = await review(repoId, agentId);
    const pc: Json[] = trace.prompt_assembly.project_context;
    expect(pc.map((e) => [e.path, e.source, e.status])).toEqual([
      ['specs/a.md', { kind: 'agent', name: expect.stringMatching(/^Ctx /) }, 'included'],
      ['specs/c.md', { kind: 'skill', name: skillName }, 'included'],
    ]);
    for (const e of pc) expect(e.tokens).toBeGreaterThan(0);
  });

  it('AC-13: over-budget doc absent from prompt, listed in trace; later docs still tried', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    const list = (await json('GET', `/repos/${repoId}/context`)) as unknown as Json[];
    const tok = (p: string) => list.find((x) => x.path === p)!.tokens as number;
    const budget = tok('specs/a.md') + tok('specs/c.md');
    expect(tok('docs/big.md')).toBeGreaterThan(budget);
    await attach(repoId, 'agent', agentId, ['specs/a.md', 'docs/big.md', 'specs/c.md']);
    await setBudget(budget);
    try {
      const trace = await review(repoId, agentId);
      expect(trace.prompt_assembly.project_context.map((e: Json) => e.status)).toEqual(['included', 'over_budget', 'included']);
      expect(trace.prompt_assembly.user).not.toContain('BIG-MARKER');
      expect(trace.prompt_assembly.user).toContain('CHARLIE-MARKER');
      expect(trace.specs_read).toEqual(['specs/a.md', 'specs/c.md']);
    } finally {
      await setBudget(8000);
    }
  });

  it('AC-16: budget 0 → no block, every entry over_budget', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    await attach(repoId, 'agent', agentId, ['specs/a.md', 'docs/b.md']);
    await setBudget(0);
    try {
      const trace = await review(repoId, agentId);
      expect(trace.prompt_assembly.user).not.toContain('## Project context');
      expect(trace.prompt_assembly.project_context.map((e: Json) => e.status)).toEqual(['over_budget', 'over_budget']);
    } finally {
      await setBudget(8000);
    }
  });

  it('AC-14: missing attached doc → run done, status missing', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    await writeFile(join(clone, 'specs/temp.md'), '# temp');
    await attach(repoId, 'agent', agentId, ['specs/temp.md', 'specs/a.md']);
    await rm(join(clone, 'specs/temp.md'));
    const trace = await review(repoId, agentId);
    expect(trace.prompt_assembly.project_context.map((e: Json) => [e.path, e.status])).toEqual([
      ['specs/temp.md', 'missing'],
      ['specs/a.md', 'included'],
    ]);
    expect(trace.prompt_assembly.user).toContain('ALPHA-MARKER');
  });

  it('R3-1/AC-14: an attached path replaced by a symlink inside the clone is missing and its target never reaches the prompt', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    await mkdir(join(clone, 'secret'), { recursive: true });
    await writeFile(join(clone, 'secret/private.txt'), 'LINK-TARGET-SECRET');
    await writeFile(join(clone, 'specs/swap.md'), '# swap');
    await attach(repoId, 'agent', agentId, ['specs/swap.md', 'specs/a.md']);
    await rm(join(clone, 'specs/swap.md'));
    await symlink('../secret/private.txt', join(clone, 'specs/swap.md'));
    const trace = await review(repoId, agentId);
    expect(trace.prompt_assembly.project_context.map((e: Json) => [e.path, e.status])).toEqual([
      ['specs/swap.md', 'missing'],
      ['specs/a.md', 'included'],
    ]);
    expect(JSON.stringify(trace)).not.toContain('LINK-TARGET-SECRET');
  });

  it('AC-18: trace text unchanged after the repo file changes', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    await writeFile(join(clone, 'specs/mutable.md'), '# M\nBEFORE-MARKER');
    await attach(repoId, 'agent', agentId, ['specs/mutable.md']);
    const first = await review(repoId, agentId);
    await writeFile(join(clone, 'specs/mutable.md'), '# M\nAFTER-MARKER');
    expect(first.prompt_assembly.specs).toContain('BEFORE-MARKER');
    const again = await json('GET', `/runs/${lastRunId}/trace`);
    expect(again.prompt_assembly.specs).toContain('BEFORE-MARKER');
    expect(again.prompt_assembly.specs).not.toContain('AFTER-MARKER');
  });

  it('AC-19: no attachments for this repo → no block, no project_context', async () => {
    const repoA = await newRepo();
    const repoB = await newRepo();
    const agentId = await newAgent();
    await attach(repoA, 'agent', agentId, ['specs/a.md']);
    const trace = await review(repoB, agentId);
    expect(trace.prompt_assembly.user).not.toContain('## Project context');
    expect(trace.prompt_assembly.project_context).toBeUndefined();
    expect(trace.specs_read).toEqual([]);
  });

  it('a globally disabled skill contributes no documents', async () => {
    const repoId = await newRepo();
    const agentId = await newAgent();
    const skillId = await newSkill();
    await app.inject({ method: 'PUT', url: `/agents/${agentId}/skills`, payload: { items: [{ skill_id: skillId, enabled: true }] } });
    await attach(repoId, 'skill', skillId, ['specs/c.md']);
    await app.inject({ method: 'PUT', url: `/skills/${skillId}`, payload: { enabled: false } });
    const trace = await review(repoId, agentId);
    expect(trace.prompt_assembly.user).not.toContain('CHARLIE-MARKER');
    expect(trace.prompt_assembly.project_context).toBeUndefined();
  });
});
