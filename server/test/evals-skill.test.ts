import { describe, it, expect, vi, afterEach } from 'vitest';
import { EvalSkillRunStart } from '@devdigest/shared';
import type { EvalMetrics, EvalRunSummary, StructuredRequest } from '@devdigest/shared';
import { MockLLMProvider } from '../src/adapters/mocks.js';
import { ConflictError, NotFoundError } from '../src/platform/errors.js';
import { EvalInputError } from '../src/modules/evals/errors.js';
import { skillRunStartInputError, validationIssues } from '../src/modules/evals/helpers.js';
import { AGENT, SKILL, WS, agentRow, editorBody, setup, skillForEval } from './helpers/evals-fakes.js';

/**
 * Skill evals (SPEC-07, S7/AC-1…20), server side. Model-free: MockLLMProvider and an in-memory store;
 * the executor runs the real review pipeline on the mock.
 */

const RUN = { trials: 1, host_agent_id: AGENT };

afterEach(() => {
  vi.useRealTimers();
});

/** A store with one confirmed skill case, ready to run. */
async function withSkillCase(opts: Parameters<typeof setup>[0] = {}) {
  const ctx = setup(opts);
  const record = await ctx.svc.createSkillCaseFromEditor(WS, SKILL, editorBody());
  return { ...ctx, caseId: record.id };
}

const metrics = (over: Partial<EvalMetrics> = {}): EvalMetrics => ({
  recall: 0.5, precision: 0.5, grounding_pass_rate: 1, traces_passed: 1, traces_total: 2, unlabeled: 0, invalid_citations: 0, ...over,
});

const summary = (id: string, over: Partial<EvalRunSummary> = {}): EvalRunSummary => ({
  id, owner_kind: 'skill', agent_id: null, agent_name: null, skill_id: SKILL, skill_name: 'under-test', skill_version: 4,
  host_agent_id: AGENT, host_agent_name: 'Agent', host_agent_version: 3, status: 'done', error: null, trials: 1, agent_version: null,
  model: 'gpt-4.1', provider: 'openai', dataset_version: 1, dataset_hash: null, metrics: metrics(), cost_usd: null,
  started_at: '2026-12-01T10:00:00Z', finished_at: '2026-12-01T10:01:00Z', ...over,
});

describe('EvalsService — skill cases', () => {
  it('S7/AC-3: a Case Editor case is owned by the skill, confirmed, with the agent validation (400 per field)', async () => {
    const ctx = setup();
    const rec = await ctx.svc.createSkillCaseFromEditor(WS, SKILL, editorBody());
    // Expected: owner = the skill, status confirmed, listed under the skill and NOT under the agent.
    expect(rec).toMatchObject({ owner_kind: 'skill', owner_id: SKILL, status: 'confirmed', check_running: false, last_result: null });
    expect((await ctx.svc.listSkillCases(WS, SKILL)).map((c) => c.id)).toEqual([rec.id]);
    expect(await ctx.svc.listCases(WS, AGENT)).toEqual([]);
    // Same 400 as the agent Case Editor: an empty name is rejected with the field named.
    const err = await ctx.svc.createSkillCaseFromEditor(WS, SKILL, editorBody({ name: '  ' })).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EvalInputError);
    expect(Object.keys((err as EvalInputError).details as object)).toEqual(['fields']);
    // An unknown skill is a 404.
    await expect(ctx.svc.createSkillCaseFromEditor(WS, 'nope', editorBody())).rejects.toThrow(new NotFoundError('Skill not found'));
    await expect(ctx.svc.listSkillCases(WS, 'nope')).rejects.toThrow(new NotFoundError('Skill not found'));
  });

  it('S7/AC-4: editing and deleting a skill case persists and bumps the SKILL dataset', async () => {
    const ctx = await withSkillCase();
    const [c] = await ctx.svc.listSkillCases(WS, SKILL);
    const patched = await ctx.svc.patchCase(WS, c!.id, { name: 'Renamed' });
    expect(patched.name).toBe('Renamed');
    // Expected: the list shows the change; creation (1) + rename (2).
    expect((await ctx.svc.listSkillCases(WS, SKILL))[0]!.name).toBe('Renamed');
    expect(ctx.store.skillVersion).toBe(2);
    await ctx.svc.deleteCase(WS, c!.id);
    expect(await ctx.svc.listSkillCases(WS, SKILL)).toEqual([]);
    expect(ctx.store.skillVersion).toBe(3);
    expect(ctx.store.version).toBe(0);
  });

  it('S7/AC-5: the skill dataset counter is separate from the agent one', async () => {
    const ctx = setup();
    await ctx.svc.createSkillCaseFromEditor(WS, SKILL, editorBody());
    // Expected: skill counter 1, the agent counter untouched; then an agent case moves only the agent counter.
    expect([ctx.store.skillVersion, ctx.store.version]).toEqual([1, 0]);
    await ctx.svc.createFromEditor(WS, AGENT, editorBody());
    expect([ctx.store.skillVersion, ctx.store.version]).toEqual([1, 1]);
  });
});

describe('EvalsService — owner choice (Turn into eval case)', () => {
  it('S7/AC-6: owner options = the agent first, then the skills of the review; none → only the agent', async () => {
    const plain = setup();
    expect((await plain.svc.preview(WS, 'fi1')).owner_options).toEqual([{ kind: 'agent', id: AGENT, name: 'Agent' }]);
    const ctx = setup();
    ctx.store.reviewSkillList = [{ id: SKILL, name: 'under-test' }];
    expect((await ctx.svc.preview(WS, 'fi1')).owner_options).toEqual([
      { kind: 'agent', id: AGENT, name: 'Agent' },
      { kind: 'skill', id: SKILL, name: 'under-test' },
    ]);
  });

  it('S7/AC-6: saving for a skill creates the case for the skill with the SPEC-06 kind/status rules; default is the agent', async () => {
    const ctx = setup();
    ctx.store.reviewSkillList = [{ id: SKILL, name: 'under-test' }];
    const { record, created } = await ctx.svc.createFromFinding(WS, 'fi1', { owner_kind: 'skill', owner_id: SKILL });
    // Accepted finding → must_find + confirmed, owned by the skill; the skill dataset moved, the agent's did not.
    expect(created).toBe(true);
    expect(record).toMatchObject({ owner_kind: 'skill', owner_id: SKILL, kind: 'must_find', status: 'confirmed' });
    expect([ctx.store.skillVersion, ctx.store.version]).toEqual([1, 0]);
    // Same finding again, whatever owner is chosen → the existing case (one case per finding).
    const again = await ctx.svc.createFromFinding(WS, 'fi1', { owner_kind: 'agent' });
    expect(again.created).toBe(false);
    expect(again.record.id).toBe(record.id);
    // Without a body the owner is the agent.
    const other = setup();
    expect((await other.svc.createFromFinding(WS, 'fi1')).record).toMatchObject({ owner_kind: 'agent', owner_id: AGENT });
  });

  it('S7/AC-6: a skill that was not in the review → 400 "Choose the agent or a skill of this review", nothing saved', async () => {
    const ctx = setup();
    ctx.store.reviewSkillList = [{ id: SKILL, name: 'under-test' }];
    for (const choice of [{ owner_kind: 'skill' as const, owner_id: 'other-skill' }, { owner_kind: 'skill' as const }]) {
      await expect(ctx.svc.createFromFinding(WS, 'fi1', choice)).rejects.toThrow(new EvalInputError('Choose the agent or a skill of this review'));
    }
    expect(ctx.store.cases.size).toBe(0);
  });
});

describe('EvalsService — skill runs', () => {
  it('S7/AC-7: start answers an id; the run is running for the host and executes in the background', async () => {
    const ctx = await withSkillCase();
    const { id } = await ctx.svc.startSkillRun(WS, SKILL, RUN);
    // Expected: a running skill run, agent_id null, host = the selected agent; then done after the background execution.
    expect(ctx.store.runs.get(id)).toMatchObject({ status: 'running', ownerKind: 'skill', agentId: null, skillId: SKILL, hostAgentId: AGENT, trials: 1 });
    await ctx.settle();
    expect(ctx.store.runs.get(id)!.status).toBe('done');
  });

  it('S7/AC-8: reviews with the host prompt, model and ONLY this skill (the host\'s own skills left out)', async () => {
    const agent = agentRow({ systemPrompt: 'HOST PROMPT', model: 'host-model' });
    const ctx = await withSkillCase({ agent });
    await ctx.svc.startSkillRun(WS, SKILL, RUN);
    await ctx.settle();
    // The host's effective skill is `sk1`; the run injects only the skill under test.
    expect(ctx.built[0]!.skills).toEqual([{ id: SKILL, name: 'under-test', body: 'SKILL BODY' }]);
    expect(ctx.built[0]!.agent).toMatchObject({ id: AGENT, provider: 'openai', repoIntel: true });
    const calls = ctx.llm.calls.filter((c) => c.method === 'completeStructured');
    expect(calls).toHaveLength(1);
    const req = calls[0]!.req as StructuredRequest<unknown>;
    expect(req.model).toBe('host-model');
    expect(JSON.stringify(req.messages)).toContain('HOST PROMPT');
  });

  it('S7/AC-9: the snapshot keeps skill id/version/body and host id/name/version/config; later edits do not change it', async () => {
    const agent = agentRow({ systemPrompt: 'HOST PROMPT' });
    const ctx = await withSkillCase({ agent });
    const { id } = await ctx.svc.startSkillRun(WS, SKILL, RUN);
    // Edit everything after the start: the skill, the host and the case.
    ctx.store.skills.set(SKILL, skillForEval({ version: 9, body: 'EDITED BODY' }));
    agent.systemPrompt = 'EDITED PROMPT';
    agent.version = 8;
    await ctx.svc.patchCase(WS, [...ctx.store.cases.keys()][0]!, { name: 'Edited case' });
    const run = ctx.store.runs.get(id)!;
    expect(run.input.skill).toEqual({ skillId: SKILL, skillVersion: 4, hostAgentId: AGENT, hostAgentName: 'Agent', hostAgentVersion: 3 });
    expect(run.config).toMatchObject({ system_prompt: 'HOST PROMPT', skills: [{ id: SKILL, body: 'SKILL BODY' }] });
    expect(run.cases[0]!.name).toBe('Manual case');
    // The skill dataset version at start (1) and a sha256 hash are stored.
    expect(run.datasetVersion).toBe(1);
    expect(run.datasetHash).toMatch(/^[0-9a-f]{64}$/);
    await ctx.settle();
    // The executed review used the snapshot, not the edited skill.
    expect(ctx.built[0]!.skills).toEqual([{ id: SKILL, name: 'under-test', body: 'SKILL BODY' }]);
  });

  it('S7/AC-10: trials out of range, no confirmed cases or an unknown host → 400 with the reason, no run', async () => {
    const ctx = setup();
    // Out-of-range trials never reach the service: the route schema rejects them and the mapper names the reason.
    const bad = [0, 6].map((trials) => EvalSkillRunStart.safeParse({ trials, host_agent_id: AGENT }));
    expect(bad.map((r) => r.success)).toEqual([false, false]);
    const issues = bad[0]!.success ? [] : bad[0]!.error.issues.map((i) => ({ path: i.path, message: i.message }));
    expect(skillRunStartInputError(issues).message).toBe('trials must be an integer from 1 to 5');
    expect(skillRunStartInputError([{ path: ['host_agent_id'], message: 'Required' }]).message).toBe('Select a host agent');
    expect(validationIssues({})).toEqual([]);
    // No confirmed cases.
    await expect(ctx.svc.startSkillRun(WS, SKILL, RUN)).rejects.toThrow(new EvalInputError('No confirmed eval cases to run'));
    // Unknown host (a case exists).
    await ctx.svc.createSkillCaseFromEditor(WS, SKILL, editorBody());
    await expect(ctx.svc.startSkillRun(WS, SKILL, { trials: 1, host_agent_id: 'ghost' })).rejects.toThrow(new EvalInputError('Host agent not found'));
    // An unknown skill is a 404; none of the failures created a run.
    await expect(ctx.svc.startSkillRun(WS, 'nope', RUN)).rejects.toThrow(new NotFoundError('Skill not found'));
    expect(ctx.store.runs.size).toBe(0);
  });

  it('S7/AC-11: a second run for the skill → 409 "Run already in progress"; the host agent\'s own run is not blocked', async () => {
    const ctx = await withSkillCase();
    await ctx.svc.startSkillRun(WS, SKILL, RUN);
    await expect(ctx.svc.startSkillRun(WS, SKILL, RUN)).rejects.toThrow(new ConflictError('Run already in progress'));
    expect(ctx.store.runs.size).toBe(1);
    // The host agent can still run its own cases (separate lock, skill runs keep agent_id null).
    await ctx.svc.createFromEditor(WS, AGENT, editorBody());
    await expect(ctx.svc.startRun(WS, AGENT, { trials: 1 })).resolves.toHaveProperty('id');
    await ctx.settle();
  });

  it('S7/AC-12: provider failing on every case-trial → failed with the fixed reason, no provider text', async () => {
    const llm = new MockLLMProvider('openai');
    llm.completeStructured = async () => { throw new Error('UPSTREAM-LEAK raw body'); };
    const ctx = await withSkillCase({ llm });
    const { id } = await ctx.svc.startSkillRun(WS, SKILL, RUN);
    await ctx.settle();
    expect(ctx.store.runs.get(id)).toMatchObject({ status: 'failed', error: 'Every case failed: The model call failed' });
    expect(JSON.stringify(ctx.store.runs.get(id))).not.toContain('LEAK');
  });

  it('S7/AC-12: a hung call fails the run at the 30-minute deadline', async () => {
    vi.useFakeTimers();
    const ctx = await withSkillCase({ llm: new MockLLMProvider('openai', { gate: new Promise<void>(() => {}) }) });
    const { id } = await ctx.svc.startSkillRun(WS, SKILL, RUN);
    const done = ctx.settle();
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 1);
    await done;
    expect(ctx.store.runs.get(id)).toMatchObject({ status: 'failed', error: 'Run exceeded the 30-minute deadline' });
  });

  it('S7/AC-12: skill deleted mid-run → "Skill was deleted"; host deleted mid-run → "Host agent was deleted"', async () => {
    const skillCtx = await withSkillCase();
    const a = await skillCtx.svc.startSkillRun(WS, SKILL, RUN);
    skillCtx.store.skillGone = true;
    await skillCtx.settle();
    expect(skillCtx.store.runs.get(a.id)).toMatchObject({ status: 'failed', error: 'Skill was deleted' });
    const hostCtx = await withSkillCase();
    const b = await hostCtx.svc.startSkillRun(WS, SKILL, RUN);
    hostCtx.store.hostGone = true;
    await hostCtx.settle();
    expect(hostCtx.store.runs.get(b.id)).toMatchObject({ status: 'failed', error: 'Host agent was deleted' });
  });

  it('S7/AC-13: a done skill run stores the SPEC-06 metrics', async () => {
    const ctx = await withSkillCase();
    const { id } = await ctx.svc.startSkillRun(WS, SKILL, RUN);
    await ctx.settle();
    // The mock model cites src/a.ts:2 (inside the case range), so the single must_find case is found.
    expect(ctx.store.runs.get(id)!.metrics!.metrics).toMatchObject({ recall: 1, precision: 1, grounding_pass_rate: 1, traces_passed: 1, traces_total: 1, unlabeled: 0, invalid_citations: 0 });
  });

  it('S7/AC-20: a globally disabled skill is accepted and injected', async () => {
    const ctx = await withSkillCase();
    ctx.store.skills.set(SKILL, skillForEval({ enabled: false }));
    const { id } = await ctx.svc.startSkillRun(WS, SKILL, RUN);
    await ctx.settle();
    expect(ctx.store.runs.get(id)!.status).toBe('done');
    expect(ctx.built[0]!.skills).toEqual([{ id: SKILL, name: 'under-test', body: 'SKILL BODY' }]);
    // A single-case run of the same disabled skill works too.
    const caseId = [...ctx.store.cases.keys()][0]!;
    await expect(ctx.svc.startCaseCheck(WS, caseId, {})).resolves.toHaveProperty('id');
    await ctx.settle();
  });
});

describe('EvalsService — skill dashboard and overview', () => {
  it('S7/AC-14: latest done run with the delta vs the previous done run; "—" (null) before the first', async () => {
    const ctx = await withSkillCase();
    const empty = await ctx.svc.skillDashboard(WS, SKILL);
    expect(empty).toMatchObject({ latest: null, deltas: null, runs: [], cases_total: 1, cases_confirmed: 1, skill_name: 'under-test' });
    ctx.store.summaries = [
      summary('r2', { metrics: metrics({ recall: 0.75 }) }),
      summary('r1', { metrics: metrics({ recall: 0.5 }) }),
    ];
    const dash = await ctx.svc.skillDashboard(WS, SKILL);
    // Expected: latest = r2 (newest first), recall delta = 0.75 - 0.5.
    expect(dash.latest?.id).toBe('r2');
    expect(dash.deltas?.recall).toBeCloseTo(0.25, 6);
    expect(dash.runs.map((r) => r.id)).toEqual(['r2', 'r1']);
  });

  it('S7/AC-15: the dashboard warns when the listed runs use different dataset versions', async () => {
    const ctx = await withSkillCase();
    ctx.store.summaries = [summary('r2', { dataset_version: 2 }), summary('r1', { dataset_version: 1 })];
    expect((await ctx.svc.skillDashboard(WS, SKILL)).dataset_warning).toEqual({ a: 1, b: 2 });
    ctx.store.summaries = [summary('r2'), summary('r1')];
    expect((await ctx.svc.skillDashboard(WS, SKILL)).dataset_warning).toBeNull();
  });

  it('S7/AC-19: the dashboard lists hosts A→Z and defaults to the first with the skill effective', async () => {
    const ctx = await withSkillCase();
    ctx.store.hosts = [
      { id: 'c', name: 'Gamma', version: 1, hasSkillEffective: true },
      { id: 'a', name: 'Alpha', version: 1, hasSkillEffective: false },
      { id: 'b', name: 'Beta', version: 1, hasSkillEffective: true },
    ];
    const dash = await ctx.svc.skillDashboard(WS, SKILL);
    expect(dash.hosts.map((h) => h.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(dash.default_host_agent_id).toBe('b');
  });

  it('S7/AC-18: overview.skills lists skills with at least one case and their latest done run', async () => {
    const ctx = setup();
    expect((await ctx.svc.overview(WS)).skills).toEqual([]);
    await ctx.svc.createSkillCaseFromEditor(WS, SKILL, editorBody());
    ctx.store.latestSkill.set(SKILL, summary('r1'));
    const { skills } = await ctx.svc.overview(WS);
    expect(skills).toHaveLength(1);
    expect(skills[0]).toMatchObject({ skill_id: SKILL, skill_name: 'under-test', cases_total: 1, cases_confirmed: 1, latest: { id: 'r1' } });
  });
});

describe('EvalsService — skill case check', () => {
  it('S7/AC-17: runs the case with the selected host and only this skill; accepted while a skill run runs', async () => {
    const agent = agentRow({ model: 'host-model' });
    const ctx = await withSkillCase({ agent });
    await ctx.svc.startSkillRun(WS, SKILL, RUN); // a skill run is running
    const { id } = await ctx.svc.startCaseCheck(WS, ctx.caseId, { host_agent_id: AGENT });
    // The check froze the host config with only the skill; its agent is the host.
    expect(ctx.store.checks.get(id)).toMatchObject({ agentId: AGENT });
    expect(ctx.store.checks.get(id)!.config).toMatchObject({ model: 'host-model', skills: [{ id: SKILL, name: 'under-test', body: 'SKILL BODY' }] });
    await ctx.settle();
    expect(ctx.store.checks.get(id)!.status).toBe('done');
    expect((await ctx.svc.getCaseRecord(WS, ctx.caseId)).last_result).toMatchObject({ source: 'check', pass: true });
  });

  it('S7/AC-17 / R1-5: an unknown host_agent_id on a skill case -> 400 "Host agent not found", same as a skill run (S7/AC-10)', async () => {
    const ctx = await withSkillCase();
    await expect(ctx.svc.startCaseCheck(WS, ctx.caseId, { host_agent_id: 'ghost' })).rejects.toThrow(new EvalInputError('Host agent not found'));
  });

  it('S7/AC-17: without a host in the body the default host (AC-19) is used; no host at all → 404 "Agent not found"', async () => {
    const ctx = await withSkillCase();
    const { id } = await ctx.svc.startCaseCheck(WS, ctx.caseId, {});
    expect(ctx.store.checks.get(id)!.agentId).toBe(AGENT);
    await ctx.settle();
    // No agent in the workspace at all → nothing to host the check.
    const none = await withSkillCase({ agent: null });
    none.store.hosts = [];
    await expect(none.svc.startCaseCheck(WS, none.caseId, {})).rejects.toThrow(new NotFoundError('Agent not found'));
  });
});
