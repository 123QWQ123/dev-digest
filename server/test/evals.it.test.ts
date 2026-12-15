import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { EvalsRepository } from '../src/modules/evals/repository.js';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import type { Finding, Review } from '@devdigest/shared';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

if (!hasDocker) {
  // eslint-disable-next-line no-console
  console.warn('[evals] Docker not available — skipping integration tests.');
}

const PATCH = '@@ -1,1 +1,2 @@\n export const a = 1;\n+export const b = 2;';
const DIFF = `diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n${PATCH}`;
const FINDING: Finding = {
  id: 'f1', severity: 'WARNING', category: 'bug', title: 'b is unused', file: 'src/a.ts', start_line: 2, end_line: 2,
  rationale: 'r', suggestion: null, confidence: 0.9, kind: 'finding', scope: null,
};
const REVIEW: Review = { verdict: 'comment', summary: 's', score: 70, findings: [FINDING] };

/**
 * Eval pipeline (SPEC-06) over HTTP: case creation from findings and the Case Editor, background runs
 * with a mocked model, the one-running-run guard, Compare/Promote, orphan sweep. Also proves migration
 * 0021 applies on a fresh database.
 */
d('eval pipeline (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let findingId: string;
  let undecidedId: string;

  beforeAll(async () => {
    pg = await startPg();
    ({ workspaceId } = await seed(pg.handle.db));
  });
  afterAll(async () => {
    await pg?.stop();
  });

  function makeApp(delayMs = 0) {
    return buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient({ diff: DIFF }),
        github: new MockGitHubClient(),
        llm: {
          openai: new MockLLMProvider('openai', { structuredBySchema: { Review: REVIEW }, ...(delayMs ? { delayMs } : {}) }),
          openrouter: new MockLLMProvider('openai', {}),
        },
      },
    });
  }

  async function newAgent(app: Awaited<ReturnType<typeof makeApp>>, name: string, prompt = 'P1'): Promise<string> {
    const res = await app.inject({ method: 'POST', url: '/agents', payload: { name, provider: 'openai', model: 'gpt-4.1', system_prompt: prompt } });
    return res.json().id as string;
  }

  async function waitDone(app: Awaited<ReturnType<typeof makeApp>>, runId: string) {
    for (let i = 0; i < 100; i++) {
      const run = (await app.inject({ method: 'GET', url: `/eval-runs/${runId}` })).json();
      if (run.status !== 'running') return run;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('eval run did not finish');
  }

  /** PR + stored patch + a review by `agentId` with one accepted and one undecided finding. */
  async function seedFindings(agentId: string) {
    const db = pg.handle.db;
    const [repo] = await db.insert(t.repos).values({ workspaceId, owner: 'acme', name: `r${agentId.slice(0, 6)}`, fullName: `acme/r${agentId.slice(0, 6)}` }).returning();
    const [pr] = await db.insert(t.pullRequests).values({
      workspaceId, repoId: repo!.id, number: 1, title: 'T', author: 'a', branch: 'b', base: 'main', headSha: 'sha1',
    }).returning();
    await db.insert(t.prFiles).values({ prId: pr!.id, path: 'src/a.ts', additions: 1, deletions: 0, patch: PATCH });
    const [rev] = await db.insert(t.reviews).values({ workspaceId, prId: pr!.id, agentId, kind: 'review', verdict: 'comment', summary: 's', score: 70, model: 'm' }).returning();
    const row = { reviewId: rev!.id, file: 'src/a.ts', startLine: 2, endLine: 2, severity: 'WARNING', category: 'bug', title: 'b is unused', rationale: 'r', confidence: 0.9 };
    const [accepted] = await db.insert(t.findings).values({ ...row, acceptedAt: new Date() }).returning();
    const [undecided] = await db.insert(t.findings).values(row).returning();
    findingId = accepted!.id;
    undecidedId = undecided!.id;
  }

  it('AC-1/AC-48/AC-5: preview saves nothing; POST creates 201, again 200 with the same case; undecided -> 409', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Cases agent');
    await seedFindings(agentId);

    const preview = await app.inject({ method: 'GET', url: `/findings/${findingId}/eval-case/preview` });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({ kind: 'must_find', status: 'confirmed', file: 'src/a.ts' });
    expect((await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-cases` })).json()).toEqual([]);

    const first = await app.inject({ method: 'POST', url: `/findings/${findingId}/eval-case` });
    expect(first.statusCode).toBe(201);
    const second = await app.inject({ method: 'POST', url: `/findings/${findingId}/eval-case` });
    expect(second.statusCode).toBe(200);
    expect(second.json().id).toBe(first.json().id);
    expect((await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-cases` })).json()).toHaveLength(1);

    const undecided = await app.inject({ method: 'POST', url: `/findings/${undecidedId}/eval-case` });
    expect(undecided.statusCode).toBe(409);
    await app.close();
  });

  it('AC-9: Case Editor input errors answer 400 with the field', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Editor agent');
    const res = await app.inject({
      method: 'POST', url: `/agents/${agentId}/eval-cases`,
      payload: { name: '', diff: 'nope', kind: 'must_find', file: 'x.ts', start_line: 3, end_line: 1 },
    });
    expect(res.statusCode).toBe(400);
    expect(Object.keys(res.json().error.details.fields).sort()).toEqual(['diff', 'lines', 'name']);
    await app.close();
  });

  it('AC-10/AC-11: trials 0/6 and no confirmed cases -> 400; a run answers 202 then ends done with metrics', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Run agent');
    expect((await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} })).statusCode).toBe(400);

    const created = await app.inject({
      method: 'POST', url: `/agents/${agentId}/eval-cases`,
      payload: { name: 'must find b', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 },
    });
    expect(created.statusCode).toBe(201);
    for (const trials of [0, 6]) {
      expect((await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: { trials } })).statusCode).toBe(400);
    }

    const started = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: { trials: 1 } });
    expect(started.statusCode).toBe(202);
    const run = await waitDone(app, started.json().id);
    expect(run).toMatchObject({ status: 'done', trials: 1, dataset_version: 1 });
    expect(run.metrics).toMatchObject({ recall: 1, precision: 1, traces_passed: 1, traces_total: 1 });
    expect(run.results).toHaveLength(1);

    const dash = (await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-dashboard` })).json();
    expect(dash.trend).toHaveLength(1);
    const overview = (await app.inject({ method: 'GET', url: '/evals/overview' })).json();
    expect(overview.agents.some((a: { agent_id: string }) => a.agent_id === agentId)).toBe(true);
    await app.close();
  });

  it('AC-19: a second run while one is running -> 409 "Run already in progress"', async () => {
    const app = await makeApp(400);
    const agentId = await newAgent(app, 'Busy agent');
    await app.inject({
      method: 'POST', url: `/agents/${agentId}/eval-cases`,
      payload: { name: 'c', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 },
    });
    const first = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} });
    expect(first.statusCode).toBe(202);
    const second = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.message).toBe('Run already in progress');
    expect(await waitDone(app, first.json().id)).toMatchObject({ status: 'done' });
    expect((await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-runs` })).json()).toHaveLength(1);
    await app.close();
  });

  it('AC-38: promoting the newer run saves its config as a new agent version', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Promote agent', 'PROMPT ONE');
    await app.inject({
      method: 'POST', url: `/agents/${agentId}/eval-cases`,
      payload: { name: 'c', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 },
    });
    const run1 = (await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} })).json().id as string;
    await waitDone(app, run1);
    await app.inject({ method: 'PUT', url: `/agents/${agentId}`, payload: { system_prompt: 'PROMPT TWO' } });
    const run2 = (await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} })).json().id as string;
    await waitDone(app, run2);
    await app.inject({ method: 'PUT', url: `/agents/${agentId}`, payload: { system_prompt: 'PROMPT THREE' } });

    const cmp = (await app.inject({ method: 'GET', url: `/eval-runs/compare?a=${run1}&b=${run2}` })).json();
    expect(cmp).toMatchObject({ prompt_a: 'PROMPT ONE', prompt_b: 'PROMPT TWO', promotable: true });

    const promoted = await app.inject({ method: 'POST', url: `/eval-runs/${run2}/promote` });
    expect(promoted.statusCode).toBe(200);
    expect(promoted.json().version).toBe(4); // v1 create, v2 + v3 edits, v4 promote
    const agent = (await app.inject({ method: 'GET', url: `/agents/${agentId}` })).json();
    expect(agent).toMatchObject({ version: 4, system_prompt: 'PROMPT TWO' });
    // The config now equals the run's -> a second promote is refused (AC-39).
    expect((await app.inject({ method: 'POST', url: `/eval-runs/${run2}/promote` })).statusCode).toBe(409);
    await app.close();
  });

  it('AC-38: promote keeps a linked-but-disabled skill linked (and off) instead of deleting it', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Promote skills agent', 'PROMPT ONE');
    const mk = async (name: string) =>
      (await app.inject({ method: 'POST', url: '/skills', payload: { name, description: 'd', type: 'custom', body: 'b' } })).json().id as string;
    const on = await mk('promote-on');
    const off = await mk('promote-off');
    await app.inject({
      method: 'PUT', url: `/agents/${agentId}/skills`,
      payload: { items: [{ skill_id: on, enabled: true }, { skill_id: off, enabled: false }] },
    });
    await app.inject({
      method: 'POST', url: `/agents/${agentId}/eval-cases`,
      payload: { name: 'c', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 },
    });
    const run = (await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} })).json().id as string;
    await waitDone(app, run);
    await app.inject({ method: 'PUT', url: `/agents/${agentId}`, payload: { system_prompt: 'PROMPT TWO' } });

    expect((await app.inject({ method: 'POST', url: `/eval-runs/${run}/promote` })).statusCode).toBe(200);
    const links = (await app.inject({ method: 'GET', url: `/agents/${agentId}/skills` })).json() as {
      skill_id: string; enabled: boolean;
    }[];
    // The measured (effective) skill stays on; the disabled one is still linked, still off.
    expect(links.map((l) => [l.skill_id, l.enabled])).toEqual([[on, true], [off, false]]);
    await app.close();
  });

  it('AC-16: runs left running by a dead process are failed on the next boot', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Orphan agent');
    const [run] = await pg.handle.db.insert(t.evalRuns).values({ workspaceId, agentId, status: 'running', trials: 1 }).returning();
    await app.close();
    const reboot = await makeApp();
    const [after] = await pg.handle.db.select().from(t.evalRuns).where(eq(t.evalRuns.id, run!.id));
    expect(after).toMatchObject({ status: 'failed', error: 'Server restarted while the run was in progress' });
    await reboot.close();
  });

  it('AC-16: a run whose stored snapshot fails its schema is refused, never sent to the model', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Malformed snapshot agent');
    const [run] = await pg.handle.db
      .insert(t.evalRuns)
      .values({ workspaceId, agentId, status: 'running', trials: 1, configSnapshot: { provider: 'nope' }, casesSnapshot: [] })
      .returning();
    // The repository parses the jsonb snapshot instead of trusting it; the executor turns the throw into a failed run.
    await expect(new EvalsRepository(pg.handle.db).getExecutionRun(run!.id)).rejects.toThrow('eval run snapshot is malformed');
    await app.close();
  });

  it('AC-6: last_result is null once the case was edited after the run started', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Edited agent');
    const created = await app.inject({
      method: 'POST', url: `/agents/${agentId}/eval-cases`,
      payload: { name: 'must find b', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 },
    });
    const caseId = created.json().id as string;
    const started = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} });
    await waitDone(app, started.json().id);
    const before = (await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-cases` })).json();
    expect(before[0].last_result).toMatchObject({ pass: true });
    expect((await app.inject({ method: 'PATCH', url: `/eval-cases/${caseId}`, payload: { notes: 'edited' } })).statusCode).toBe(200);
    const after = (await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-cases` })).json();
    expect(after[0].last_result).toBeNull();
    await app.close();
  });

  it('AC-12/AC-13: the run snapshot read waits for the agent case-mutation lock', async () => {
    const agentId = '00000000-0000-4000-8000-0000000000aa';
    const repo = new EvalsRepository(pg.handle.db);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const gotLock = new Promise<void>((r) => (locked = r));
    const holder = pg.handle.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`eval:agent:${agentId}`}))`);
      locked();
      await held;
    });
    await gotLock;
    let settled = false;
    const snap = repo.confirmedSnapshot(workspaceId, { kind: 'agent', id: agentId }).then((r) => { settled = true; return r; });
    await new Promise((r) => setTimeout(r, 300));
    expect(settled).toBe(false);
    release();
    await holder;
    expect(await snap).toEqual({ cases: [], datasetVersion: 0 });
  });
  /** Poll GET /eval-cases/:id until its single-case run ended. */
  async function waitCheck(app: Awaited<ReturnType<typeof makeApp>>, caseId: string) {
    for (let i = 0; i < 100; i++) {
      const rec = (await app.inject({ method: 'GET', url: `/eval-cases/${caseId}` })).json();
      if (!rec.check_running) return rec;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('case check did not finish');
  }

  async function newCase(app: Awaited<ReturnType<typeof makeApp>>, agentId: string) {
    const created = await app.inject({
      method: 'POST', url: `/agents/${agentId}/eval-cases`,
      payload: { name: 'must find b', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 },
    });
    return created.json().id as string;
  }

  it('S6/AC-49/AC-50/AC-53: a check answers 202, shows check_running, ends with a result, and creates no run or dataset bump', async () => {
    const app = await makeApp(300);
    const agentId = await newAgent(app, 'Check agent');
    const caseId = await newCase(app, agentId);
    const version = (await pg.handle.db.select().from(t.evalDatasets).where(eq(t.evalDatasets.ownerId, agentId)))[0]!.version;
    const started = await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: {} });
    expect(started.statusCode).toBe(202);
    // Reload-proof running state, on GET case and in the list.
    expect((await app.inject({ method: 'GET', url: `/eval-cases/${caseId}` })).json().check_running).toBe(true);
    expect((await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-cases` })).json()[0].check_running).toBe(true);
    const rec = await waitCheck(app, caseId);
    expect(rec.last_result).toMatchObject({ source: 'check', run_id: null, pass: true, found: true, got_findings: 1, error: null });
    expect(typeof rec.last_result.duration_ms).toBe('number');
    // S6/AC-53: no eval run row, history empty, dataset version unchanged.
    expect((await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-runs` })).json()).toEqual([]);
    expect((await pg.handle.db.select().from(t.evalRuns).where(eq(t.evalRuns.agentId, agentId)))).toHaveLength(0);
    expect((await pg.handle.db.select().from(t.evalDatasets).where(eq(t.evalDatasets.ownerId, agentId)))[0]!.version).toBe(version);
    await app.close();
  });

  it('S6/AC-55: the unique running index answers a second check with 409 "Case run already in progress"', async () => {
    const app = await makeApp(400);
    const agentId = await newAgent(app, 'Busy check agent');
    const caseId = await newCase(app, agentId);
    expect((await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: {} })).statusCode).toBe(202);
    const second = await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: {} });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.message).toBe('Case run already in progress');
    await waitCheck(app, caseId);
    // S6/AC-55: only the finished check is kept.
    expect(await pg.handle.db.select().from(t.evalCaseChecks).where(eq(t.evalCaseChecks.caseId, caseId))).toHaveLength(1);
    await app.close();
  });

  it('S6/AC-52: the list shows the newer of the run and the check; a later edit shows never run', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Newer agent');
    const caseId = await newCase(app, agentId);
    const run = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} });
    await waitDone(app, run.json().id);
    expect((await app.inject({ method: 'GET', url: `/eval-cases/${caseId}` })).json().last_result).toMatchObject({ source: 'run' });
    await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: {} });
    expect((await waitCheck(app, caseId)).last_result).toMatchObject({ source: 'check' });
    expect((await app.inject({ method: 'PATCH', url: `/eval-cases/${caseId}`, payload: { notes: 'edited' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/eval-cases/${caseId}` })).json().last_result).toBeNull();
    await app.close();
  });

  it('S6/AC-56/AC-61: a check is accepted while a full run runs; unknown case -> 404', async () => {
    const app = await makeApp(300);
    const agentId = await newAgent(app, 'Parallel agent');
    const caseId = await newCase(app, agentId);
    const run = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} });
    expect(run.statusCode).toBe(202);
    expect((await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: {} })).statusCode).toBe(202);
    await waitCheck(app, caseId);
    await waitDone(app, run.json().id);
    const missing = await app.inject({ method: 'POST', url: '/eval-cases/00000000-0000-4000-8000-000000000001/check', payload: {} });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.message).toBe('Eval case not found');
    await app.close();
  });

  it('S6 edge: deleting a case while its check runs discards the result; a boot sweep fails orphaned checks', async () => {
    const app = await makeApp(300);
    const agentId = await newAgent(app, 'Delete agent');
    const caseId = await newCase(app, agentId);
    await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: {} });
    expect((await app.inject({ method: 'DELETE', url: `/eval-cases/${caseId}` })).statusCode).toBe(204);
    await new Promise((r) => setTimeout(r, 600));
    expect(await pg.handle.db.select().from(t.evalCaseChecks).where(eq(t.evalCaseChecks.caseId, caseId))).toHaveLength(0);
    await app.close();

    const app2 = await makeApp();
    const caseId2 = await newCase(app2, agentId);
    const [row] = await pg.handle.db.insert(t.evalCaseChecks).values({
      workspaceId, caseId: caseId2, agentId, status: 'running', configSnapshot: {}, caseSnapshot: {},
    }).returning();
    expect(await new EvalsRepository(pg.handle.db).failOrphanedChecks()).toBeGreaterThanOrEqual(1);
    const [after] = await pg.handle.db.select().from(t.evalCaseChecks).where(eq(t.evalCaseChecks.id, row!.id));
    expect(after).toMatchObject({ status: 'failed', error: 'Server restarted while the run was in progress' });
    await app2.close();
  });
  // ---- SPEC-07: skill evals (migration 0026, skill routes) ----

  async function newSkill(app: Awaited<ReturnType<typeof makeApp>>, name: string): Promise<string> {
    const res = await app.inject({
      method: 'POST', url: '/skills',
      payload: { name, description: 'Use when testing. Flag things.', type: 'rubric', body: `# ${name}\n\nRULE-${name}` },
    });
    return res.json().id as string;
  }

  async function newSkillCase(app: Awaited<ReturnType<typeof makeApp>>, skillId: string) {
    const created = await app.inject({
      method: 'POST', url: `/skills/${skillId}/eval-cases`,
      payload: { name: 'skill must find b', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 },
    });
    expect(created.statusCode).toBe(201);
    return created.json().id as string;
  }

  it('S7/AC-3/AC-5: a skill case is owned by the skill with a dataset row of its own; the agent dataset is untouched', async () => {
    const app = await makeApp();
    const agentId = await newAgent(app, 'Dataset agent');
    const skillId = await newSkill(app, 'dataset-skill');
    const caseId = await newSkillCase(app, skillId);
    const rec = (await app.inject({ method: 'GET', url: `/eval-cases/${caseId}` })).json();
    expect(rec).toMatchObject({ owner_kind: 'skill', owner_id: skillId, status: 'confirmed' });
    expect((await app.inject({ method: 'GET', url: `/skills/${skillId}/eval-cases` })).json()).toHaveLength(1);
    const rows = await pg.handle.db.select().from(t.evalDatasets).where(eq(t.evalDatasets.ownerId, skillId));
    expect(rows).toMatchObject([{ ownerKind: 'skill', version: 1 }]);
    expect(await pg.handle.db.select().from(t.evalDatasets).where(eq(t.evalDatasets.ownerId, agentId))).toHaveLength(0);
    // Same 400 per field as the agent Case Editor.
    const bad = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-cases`, payload: { name: '', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2 } });
    expect(bad.statusCode).toBe(400);
    await app.close();
  });

  it('S7/AC-7/AC-9/AC-13: a skill run answers 202, runs inside the host with the skill snapshot and ends done with metrics', async () => {
    const app = await makeApp();
    const hostId = await newAgent(app, 'Host agent', 'HOST PROMPT');
    const skillId = await newSkill(app, 'run-skill');
    await newSkillCase(app, skillId);
    const started = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: { host_agent_id: hostId } });
    expect(started.statusCode).toBe(202);
    const run = await waitDone(app, started.json().id);
    expect(run).toMatchObject({
      status: 'done', owner_kind: 'skill', agent_id: null, skill_id: skillId, skill_name: 'run-skill', skill_version: 1,
      host_agent_id: hostId, host_agent_name: 'Host agent', host_agent_version: 1, dataset_version: 1,
    });
    expect(run.config.skills.map((x: { id: string }) => x.id)).toEqual([skillId]);
    expect(run.metrics).toMatchObject({ recall: 1, precision: 1 });
    const dash = (await app.inject({ method: 'GET', url: `/skills/${skillId}/eval-dashboard` })).json();
    expect(dash).toMatchObject({ cases_confirmed: 1, latest: { id: run.id } });
    expect(dash.hosts.map((h: { id: string }) => h.id)).toContain(hostId);
    // The skill shows up on the Eval Dashboard; its run stays out of the agents' "Recent runs".
    const overview = (await app.inject({ method: 'GET', url: '/evals/overview' })).json();
    expect(overview.skills.find((x: { skill_id: string }) => x.skill_id === skillId)).toMatchObject({ cases_confirmed: 1, latest: { id: run.id } });
    expect(overview.recent_runs.map((r: { id: string }) => r.id)).not.toContain(run.id);
    await app.close();
  });

  it('S7/AC-10/AC-11: 400 reasons and one running run per skill, independent of the host agent\'s own runs', async () => {
    const app = await makeApp(300);
    const hostId = await newAgent(app, 'Lock host');
    const skillId = await newSkill(app, 'lock-skill');
    const none = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: { host_agent_id: hostId } });
    expect(none.statusCode).toBe(400);
    expect(none.json().error.message).toBe('No confirmed eval cases to run');
    await newSkillCase(app, skillId);
    const badTrials = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: { host_agent_id: hostId, trials: 6 } });
    expect(badTrials.json().error.message).toBe('trials must be an integer from 1 to 5');
    const noHost = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: {} });
    expect(noHost.json().error.message).toBe('Select a host agent');
    const ghost = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: { host_agent_id: '00000000-0000-4000-8000-000000000002' } });
    expect(ghost.json().error.message).toBe('Host agent not found');
    const first = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: { host_agent_id: hostId } });
    expect(first.statusCode).toBe(202);
    const second = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: { host_agent_id: hostId } });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.message).toBe('Run already in progress');
    // The host agent's own run is not blocked by the skill run.
    await newCase(app, hostId);
    const own = await app.inject({ method: 'POST', url: `/agents/${hostId}/eval-runs`, payload: {} });
    expect(own.statusCode).toBe(202);
    await waitDone(app, first.json().id);
    await waitDone(app, own.json().id);
    await app.close();
  });

  it('S7/AC-17: a skill case check runs with the selected host (or the default one) and only this skill', async () => {
    const app = await makeApp();
    const hostId = await newAgent(app, 'Check host');
    const skillId = await newSkill(app, 'check-skill');
    const caseId = await newSkillCase(app, skillId);
    expect((await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: { host_agent_id: hostId } })).statusCode).toBe(202);
    const rec = await waitCheck(app, caseId);
    expect(rec.last_result).toMatchObject({ source: 'check', pass: true, error: null });
    // Without a host the server picks the default one (the seeded agents may use other mocks, so only that a check result is stored is pinned).
    expect((await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: {} })).statusCode).toBe(202);
    expect((await waitCheck(app, caseId)).last_result).toMatchObject({ source: 'check' });
    const ghost = await app.inject({ method: 'POST', url: `/eval-cases/${caseId}/check`, payload: { host_agent_id: '00000000-0000-4000-8000-000000000003' } });
    expect(ghost.statusCode).toBe(400);
    expect(ghost.json().error.message).toBe('Host agent not found');
    await app.close();
  });

  it('S7 edge: deleting a skill deletes its cases and dataset; its running run ends failed "Skill was deleted"', async () => {
    const app = await makeApp(300);
    const hostId = await newAgent(app, 'Delete host');
    const skillId = await newSkill(app, 'doomed-skill');
    await newSkillCase(app, skillId);
    await newSkillCase(app, skillId); // two cases: the owners are checked again before the second one
    const started = await app.inject({ method: 'POST', url: `/skills/${skillId}/eval-runs`, payload: { host_agent_id: hostId } });
    expect((await app.inject({ method: 'DELETE', url: `/skills/${skillId}` })).statusCode).toBeLessThan(300);
    const run = await waitDone(app, started.json().id);
    expect(run).toMatchObject({ status: 'failed', error: 'Skill was deleted', skill_id: null });
    expect(await pg.handle.db.select().from(t.evalCases).where(eq(t.evalCases.ownerId, skillId))).toHaveLength(0);
    expect(await pg.handle.db.select().from(t.evalDatasets).where(eq(t.evalDatasets.ownerId, skillId))).toHaveLength(0);
    await app.close();
  });
});
