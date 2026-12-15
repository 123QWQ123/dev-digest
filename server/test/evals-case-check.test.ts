import { describe, it, expect, vi, afterEach } from 'vitest';
import { EvalRunStart } from '@devdigest/shared';
import type { StructuredRequest } from '@devdigest/shared';
import { MockLLMProvider } from '../src/adapters/mocks.js';
import { ConflictError, ExternalServiceError, NotFoundError } from '../src/platform/errors.js';
import { AGENT, DIFF, WS, editorBody, setup } from './helpers/evals-fakes.js';

/**
 * Single-case run ("case check", SPEC-06 section G, S6/AC-49…61). Model-free: MockLLMProvider and an
 * in-memory store; the executor runs the real review pipeline on the mock.
 */

const CHECK = { host_agent_id: undefined };

/** A confirmed editor case ready to be checked. */
async function withCase(opts: Parameters<typeof setup>[0] = {}) {
  const ctx = setup(opts);
  const record = await ctx.svc.createFromEditor(WS, AGENT, editorBody());
  return { ...ctx, caseId: record.id };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('EvalsService — single-case run', () => {
  it('S6/AC-49: reviews the frozen diff once with the agent current prompt, model, provider, strategy, repo-intel and effective skills', async () => {
    const ctx = await withCase();
    const { id } = await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    await ctx.settle();
    // Exactly one review call (1 trial), made with the agent's current model and prompt.
    const calls = ctx.llm.calls.filter((c) => c.method === 'completeStructured');
    expect(calls).toHaveLength(1);
    const req = calls[0]!.req as StructuredRequest<unknown>;
    expect(req.model).toBe('gpt-4.1');
    expect(JSON.stringify(req.messages)).toContain('PROMPT');
    // The context builder got the agent's effective skills (the one skill of the agent).
    expect(ctx.built[0]!.skills).toEqual([{ id: 'sk1', name: 'skill', body: 'BODY' }]);
    // The config frozen on the check is the agent's current config, in full.
    expect(ctx.store.checks.get(id)!.config).toEqual({
      system_prompt: 'PROMPT', provider: 'openai', model: 'gpt-4.1', strategy: 'single-pass', repo_intel: true,
      skills: [{ id: 'sk1', name: 'skill', body: 'BODY' }],
    });
    expect(ctx.store.checks.get(id)!.status).toBe('done');
  });

  it('S6/AC-50: a running check is reported as check_running on the list and on GET case, then cleared', async () => {
    const ctx = await withCase();
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    // The executor is parked: the check is still running — as a page reload would see it.
    expect((await ctx.svc.getCaseRecord(WS, ctx.caseId)).check_running).toBe(true);
    expect((await ctx.svc.listCases(WS, AGENT))[0]!.check_running).toBe(true);
    await ctx.settle();
    expect((await ctx.svc.getCaseRecord(WS, ctx.caseId)).check_running).toBe(false);
    expect((await ctx.svc.listCases(WS, AGENT))[0]!.check_running).toBe(false);
  });

  it('S6/AC-51: the result keeps found, finding count, duration in ms and cost', async () => {
    let clock = 1_000;
    const llm = new MockLLMProvider('openai', {
      structuredBySchema: { Review: { verdict: 'comment', summary: 's', score: 70, findings: [{
        id: 'f1', severity: 'WARNING', category: 'bug', title: 'b is unused', file: 'src/a.ts', start_line: 2, end_line: 2,
        rationale: 'r', suggestion: null, confidence: 0.9, kind: 'finding', scope: null,
      }] } },
    });
    const call = llm.completeStructured.bind(llm);
    // The model "takes" 1.8 s on the injected clock.
    llm.completeStructured = (async (req: StructuredRequest<unknown>) => { clock += 1800; return call(req); }) as typeof llm.completeStructured;
    const ctx = await withCase({ llm, now: () => clock });
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    await ctx.settle();
    const last = (await ctx.svc.getCaseRecord(WS, ctx.caseId)).last_result;
    // Expected: source check, passed, 1 finding, 1800 ms, cost as the provider reported it.
    expect(last).toMatchObject({ source: 'check', run_id: null, pass: true, found: true, got_findings: 1, duration_ms: 1800, error: null });
    expect(last?.cost_usd).toBeCloseTo(0.001, 6);
  });

  it('S6/AC-52: a case edited after its check started shows never run', async () => {
    const ctx = await withCase();
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    await ctx.settle();
    expect((await ctx.svc.getCaseRecord(WS, ctx.caseId)).last_result).not.toBeNull();
    // The case is edited after the check started: the stored result measured an older case.
    ctx.store.cases.get(ctx.caseId)!.updatedAt = new Date(Date.now() + 60_000);
    expect((await ctx.svc.getCaseRecord(WS, ctx.caseId)).last_result).toBeNull();
  });

  it('S6/AC-53: a check creates no eval run and leaves the dataset version unchanged', async () => {
    const ctx = await withCase();
    const versionBefore = ctx.store.version;
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    await ctx.settle();
    expect(ctx.store.runs.size).toBe(0);
    expect(ctx.store.version).toBe(versionBefore);
    expect(await ctx.svc.listRuns(WS, AGENT)).toEqual([]);
  });

  it('S6/AC-54: a provider error stores only the fixed reason — not passed, no provider text', async () => {
    const llm = new MockLLMProvider('openai');
    llm.completeStructured = async () => { throw new ExternalServiceError('UPSTREAM-LEAK raw body', { raw: 'RAW-LEAK' }); };
    const ctx = await withCase({ llm });
    const { id } = await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    await ctx.settle();
    const last = (await ctx.svc.getCaseRecord(WS, ctx.caseId)).last_result;
    expect(last).toMatchObject({ source: 'check', pass: false, got_findings: 0, error: 'The model call failed' });
    expect(JSON.stringify([...ctx.store.checks.values()])).not.toContain('LEAK');
    expect(ctx.store.checks.get(id)!.status).toBe('failed');
  });

  it('S6/AC-54: a hung model call fails the check at the 30-minute deadline', async () => {
    vi.useFakeTimers();
    const llm = new MockLLMProvider('openai', { gate: new Promise<void>(() => {}) });
    const ctx = await withCase({ llm });
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    const done = ctx.settle();
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 1);
    await done;
    expect((await ctx.svc.getCaseRecord(WS, ctx.caseId)).last_result).toMatchObject({
      pass: false, error: 'Run exceeded the 30-minute deadline',
    });
  });

  it('S6/AC-54: an agent deleted while the check runs fails it with "Agent was deleted"', async () => {
    const ctx = await withCase();
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    ctx.store.agentGone = true;
    await ctx.settle();
    expect((await ctx.svc.getCaseRecord(WS, ctx.caseId)).last_result).toMatchObject({ pass: false, error: 'Agent was deleted' });
  });

  it('S6/AC-55: a second check while one runs -> 409 "Case run already in progress"; another case is not blocked', async () => {
    const ctx = await withCase();
    const other = await ctx.svc.createFromEditor(WS, AGENT, editorBody({ name: 'Other case' }));
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    await expect(ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK)).rejects.toThrow(new ConflictError('Case run already in progress'));
    // Exactly one check exists for the case — no second one was started.
    expect([...ctx.store.checks.values()].filter((k) => k.caseId === ctx.caseId)).toHaveLength(1);
    // A different case checks independently.
    await expect(ctx.svc.startCaseCheck(WS, other.id, CHECK)).resolves.toHaveProperty('id');
    await ctx.settle();
  });

  it('S6/AC-56: a check is accepted while a full run of the agent is running', async () => {
    const ctx = await withCase();
    await ctx.svc.startRun(WS, AGENT, EvalRunStart.parse({}));
    // The full run holds the per-agent lock; the check does not touch it.
    await expect(ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK)).resolves.toHaveProperty('id');
    await ctx.settle();
    expect(ctx.store.checks.size).toBe(1);
  });

  it('S6/AC-57: a draft can be checked and stays out of the next run snapshot', async () => {
    const ctx = setup();
    ctx.store.findings.set('fi2', { ...ctx.store.findings.get('fi1')!, findingId: 'fi2', acceptedAt: null, dismissedAt: new Date() });
    const { record } = await ctx.svc.createFromFinding(WS, 'fi2');
    expect(record.status).toBe('draft');
    await ctx.svc.startCaseCheck(WS, record.id, CHECK);
    await ctx.settle();
    expect((await ctx.svc.getCaseRecord(WS, record.id)).last_result).toMatchObject({ source: 'check' });
    // Still a draft: the run snapshot (confirmed cases) is empty.
    expect((await ctx.store.confirmedSnapshot(WS, { kind: 'agent', id: AGENT })).cases).toEqual([]);
  });

  it('S6/AC-61: unknown case -> 404 "Eval case not found"; agent gone -> 404 "Agent not found"', async () => {
    const ctx = setup({ agent: null });
    // A stored case whose agent no longer exists.
    const stored = await ctx.store.createCase(WS, {
      ownerKind: 'agent', ownerId: AGENT, name: 'Orphan', kind: 'must_find', status: 'confirmed', file: 'src/a.ts', startLine: 2, endLine: 2, inputDiff: DIFF,
    }, false);
    await expect(ctx.svc.startCaseCheck(WS, 'nope', CHECK)).rejects.toThrow(new NotFoundError('Eval case not found'));
    await expect(ctx.svc.startCaseCheck(WS, stored.id, CHECK)).rejects.toThrow(new NotFoundError('Agent not found'));
  });

  it('S6 edge: a case deleted while its check runs discards the result', async () => {
    const ctx = await withCase();
    await ctx.svc.startCaseCheck(WS, ctx.caseId, CHECK);
    await ctx.svc.deleteCase(WS, ctx.caseId);
    await ctx.settle();
    expect(ctx.store.checks.size).toBe(0);
    await expect(ctx.svc.getCaseRecord(WS, ctx.caseId)).rejects.toThrow(new NotFoundError('Eval case not found'));
  });
});
