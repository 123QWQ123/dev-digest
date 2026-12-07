import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/domain/errors.js';
import { GetFindingsArgs, GetFindingsOutput, RunAgentOnPrArgs, RunAgentOnPrOutput } from '../../src/domain/schemas.js';
import { getFindings } from '../../src/tools/get-findings.js';
import { runAgentOnPr } from '../../src/tools/run-agent-on-pr.js';
import { FakeApi, ids, makeAgent, makeDeps, makeFinding, makeReview, makeRun } from '../support.js';

const runArgs = (o: object = {}) =>
  RunAgentOnPrArgs.parse({ repo: 'acme/api', pr: 3, agent: ids.agent, ...o });
const findArgs = (o: object = {}) => GetFindingsArgs.parse({ repo: 'acme/api', pr: 3, ...o });

function withFindings(api: FakeApi) {
  api.reviews = [
    makeReview({
      findings: [
        makeFinding({ severity: 'SUGGESTION', title: 'nit' }),
        makeFinding({ severity: 'CRITICAL', title: 'sqli' }),
        makeFinding({ severity: 'WARNING', title: 'warn' }),
      ],
    }),
    makeReview({ id: 'other', run_id: ids.foreignRun, findings: [makeFinding({ title: 'foreign' })] }),
  ];
}

async function err(p: Promise<unknown>): Promise<ToolError> {
  const e = await p.then(
    () => undefined,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(ToolError);
  expect((e as ToolError).nextStep.length).toBeGreaterThan(0);
  return e as ToolError;
}

describe('run_agent_on_pr', () => {
  it('runs the chain in order and returns the findings of exactly its run', async () => {
    const { deps, api } = makeDeps();
    withFindings(api);
    api.runs = [makeRun({ status: 'running' })];
    api.onListRuns = (n) => {
      if (n === 2) api.runs = [makeRun()];
    };
    const out = await runAgentOnPr(deps, runArgs());

    expect(api.calls.startReview).toEqual([[ids.pr, ids.agent]]);
    expect(api.calls.refreshPull).toEqual([[ids.pr]]);
    expect(out).toMatchObject({ status: 'done', run_id: ids.run, repo: 'acme/api', pr: 3, verdict: 'request_changes' });
    expect(out.findings.map((f) => f.title)).toEqual(['sqli', 'warn', 'nit']);
    expect(out.counts).toEqual({ critical: 1, warning: 1, suggestion: 1 });
    expect(out).toMatchObject({ summary: 'Needs work.', score: 72, review_id: ids.review, total_findings: 3 });
    expect(RunAgentOnPrOutput.safeParse(out).success).toBe(true);
  });

  it('matches get_findings for the same run', async () => {
    const { deps, api } = makeDeps();
    withFindings(api);
    const run = await runAgentOnPr(deps, runArgs());
    const got = await getFindings(deps, findArgs({ run_id: ids.run }));
    const { repo, pr, next_step, ...review } = run;
    expect(got.reviews).toEqual([review]);
    expect(got).toMatchObject({ repo, pr, total_findings: 3, all_runs: false, truncated: false });
  });

  it('min_severity CRITICAL returns only CRITICAL while counts cover all', async () => {
    const { deps, api } = makeDeps();
    withFindings(api);
    const out = await runAgentOnPr(deps, runArgs({ min_severity: 'CRITICAL' }));
    expect(out.findings.map((f) => f.severity)).toEqual(['CRITICAL']);
    expect(out.counts).toEqual({ critical: 1, warning: 1, suggestion: 1 });
  });

  it('exact agent name is accepted as a tolerant fallback', async () => {
    const { deps, api } = makeDeps();
    await runAgentOnPr(deps, runArgs({ agent: 'Security Reviewer' }));
    expect(api.calls.startReview[0]?.[1]).toBe(ids.agent);
  });

  it('times out after wait_seconds with status running (no error) and a get_findings hint', async () => {
    const { deps, api, clock } = makeDeps();
    api.runs = [makeRun({ status: 'running' })];
    const out = await runAgentOnPr(deps, runArgs({ wait_seconds: 120 }));
    expect(out).toMatchObject({ status: 'running', run_id: ids.run, findings: [] });
    expect(out.next_step).toContain('get_findings');
    expect(clock.t - 1_000_000).toBe(120_000);
    expect(api.calls.listReviews).toHaveLength(0);
  });

  it('abort returns running without cancelling anything', async () => {
    const { deps, api, clock } = makeDeps();
    api.runs = [makeRun({ status: 'running' })];
    const ac = new AbortController();
    clock.onSleep = () => ac.abort();
    const out = await runAgentOnPr(deps, runArgs(), { signal: ac.signal });
    expect(out.status).toBe('running');
    expect(api.calls.startReview).toHaveLength(1);
  });

  it('sends progress only through the provided notify', async () => {
    const { deps, api } = makeDeps();
    api.runs = [makeRun({ status: 'running' })];
    const seen: number[] = [];
    await runAgentOnPr(deps, runArgs({ wait_seconds: 10 }), { notify: (u) => void seen.push(u.progress) });
    expect(seen.length).toBeGreaterThan(0);
  });

  it('disabled agent: startReview is never called', async () => {
    const { deps, api } = makeDeps();
    const e = await err(runAgentOnPr(deps, runArgs({ agent: ids.disabledAgent })));
    expect(e.code).toBe('agent_disabled');
    expect(api.calls.startReview).toHaveLength(0);
    expect(api.calls.refreshPull).toHaveLength(0);
  });

  it('unknown agent points at list_agents and starts nothing', async () => {
    const { deps, api } = makeDeps();
    const e = await err(runAgentOnPr(deps, runArgs({ agent: 'nope' })));
    expect(e.code).toBe('agent_not_found');
    expect(e.nextStep).toContain('list_agents');
    expect(api.calls.startReview).toHaveLength(0);
  });

  it.each([
    ['bad repo format', { repo: 'bad' }, 'invalid_repo'],
    ['repo not imported', { repo: 'x/y' }, 'repo_not_imported'],
    ['unknown PR', { pr: 99 }, 'pr_not_found'],
  ])('%s is an error with a next step', async (_n, over, code) => {
    const { deps, api } = makeDeps();
    const e = await err(runAgentOnPr(deps, runArgs(over)));
    expect(e.code).toBe(code);
    expect(api.calls.startReview).toHaveLength(0);
  });

  it('failed run surfaces run.error', async () => {
    const { deps, api } = makeDeps();
    api.runs = [makeRun({ status: 'failed', error: 'LLM exploded' })];
    const e = await err(runAgentOnPr(deps, runArgs()));
    expect(e).toMatchObject({ code: 'run_failed' });
    expect(e.message).toContain('LLM exploded');
  });

  it('a done run whose review is missing still returns done with empty findings', async () => {
    const { deps, api } = makeDeps();
    api.reviews = [];
    const out = await runAgentOnPr(deps, runArgs());
    expect(out).toMatchObject({ status: 'done', findings: [], verdict: null });
  });

  it('server returning no run is bad_api_response', async () => {
    const { deps, api } = makeDeps();
    api.startReview = async (prId) => ({ pr_id: prId, runs: [], reviews: [] });
    expect((await err(runAgentOnPr(deps, runArgs()))).code).toBe('bad_api_response');
  });
});

describe('get_findings', () => {
  it('default: the latest finished review of each agent, newest first', async () => {
    const { deps, api } = makeDeps();
    api.agents = [makeAgent(), makeAgent({ id: ids.agent2, name: 'Perf' })];
    api.runs = [
      makeRun({ run_id: ids.run2, agent_id: ids.agent2, agent_name: 'Perf', ran_at: '2026-12-06T12:00:00Z' }),
      makeRun({ ran_at: '2026-12-06T10:00:00Z' }),
      makeRun({ run_id: ids.foreignRun, ran_at: '2026-12-06T08:00:00Z' }),
    ];
    api.reviews = [
      makeReview({ findings: [makeFinding(), makeFinding()] }),
      makeReview({ id: 'r2', run_id: ids.run2, agent_id: ids.agent2, agent_name: 'Perf', verdict: 'approve', score: 95 }),
      makeReview({ id: 'old', run_id: ids.foreignRun, findings: [makeFinding()] }),
    ];
    const out = await getFindings(deps, findArgs());
    expect(out.reviews.map((r) => [r.run_id, r.agent_name, r.verdict])).toEqual([
      [ids.run2, 'Perf', 'approve'],
      [ids.run, 'Security Reviewer', 'request_changes'],
    ]);
    expect(out.total_findings).toBe(2);
    expect(out.all_runs).toBe(false);
    expect(GetFindingsOutput.safeParse(out).success).toBe(true);
  });

  it('all_runs returns every finished run, including older ones of the same agent', async () => {
    const { deps, api } = makeDeps();
    api.runs = [makeRun({ ran_at: '2026-12-06T10:00:00Z' }), makeRun({ run_id: ids.run2, ran_at: '2026-12-06T09:00:00Z' })];
    api.reviews = [makeReview({ findings: [makeFinding()] }), makeReview({ id: 'r2', run_id: ids.run2, findings: [makeFinding(), makeFinding()] })];
    const out = await getFindings(deps, findArgs({ all_runs: true }));
    expect(out.reviews.map((r) => r.run_id)).toEqual([ids.run, ids.run2]);
    expect(out.total_findings).toBe(3);
    expect(out.all_runs).toBe(true);
  });

  it('caps the list at 10 reviews and says so', async () => {
    const { deps, api } = makeDeps();
    api.runs = Array.from({ length: 12 }, (_, i) =>
      makeRun({ run_id: `run-${i}`, ran_at: `2026-12-06T${String(10 + i).padStart(2, '0')}:00:00Z` }),
    );
    const out = await getFindings(deps, findArgs({ all_runs: true }));
    expect(out.reviews).toHaveLength(10);
    expect(out.truncated).toBe(true);
    expect(out.next_step).toBeDefined();
  });

  it('without run_id takes the latest finished run (not a newer running one)', async () => {
    const { deps, api } = makeDeps();
    withFindings(api);
    api.runs = [
      makeRun({ run_id: ids.run2, status: 'running', ran_at: '2026-12-06T12:00:00Z' }),
      makeRun({ ran_at: '2026-12-06T10:00:00Z' }),
    ];
    const out = await getFindings(deps, findArgs());
    expect(out.reviews.map((r) => [r.run_id, r.status])).toEqual([[ids.run, 'done']]);
  });

  it('agent narrows to that agent latest run', async () => {
    const { deps, api } = makeDeps();
    api.agents = [makeAgent(), makeAgent({ id: ids.agent2, name: 'Perf' })];
    api.runs = [
      makeRun({ ran_at: '2026-12-06T12:00:00Z' }),
      makeRun({ run_id: ids.run2, agent_id: ids.agent2, ran_at: '2026-12-06T09:00:00Z' }),
    ];
    api.reviews = [makeReview({ run_id: ids.run2, findings: [makeFinding({ title: 'perf thing' })] })];
    const out = await getFindings(deps, findArgs({ agent: 'Perf' }));
    expect(out.reviews).toHaveLength(1);
    expect(out.reviews[0]?.run_id).toBe(ids.run2);
    expect(out.reviews[0]?.findings[0]?.title).toBe('perf thing');
  });

  it('may read runs of a disabled agent', async () => {
    const { deps, api } = makeDeps();
    api.runs = [makeRun({ agent_id: ids.disabledAgent })];
    expect((await getFindings(deps, findArgs({ agent: ids.disabledAgent }))).reviews[0]?.status).toBe('done');
  });

  it('foreign run_id is run_not_found', async () => {
    const { deps } = makeDeps();
    const e = await err(getFindings(deps, findArgs({ run_id: ids.foreignRun })));
    expect(e.code).toBe('run_not_found');
  });

  it('running run is not an error', async () => {
    const { deps, api } = makeDeps();
    api.runs = [makeRun({ status: 'running' })];
    const out = await getFindings(deps, findArgs({ run_id: ids.run }));
    expect(out.reviews[0]).toMatchObject({ status: 'running', findings: [] });
    expect(out.next_step).toContain('get_findings');
    expect(api.calls.listReviews).toHaveLength(0);
  });

  it('failed and cancelled runs are errors', async () => {
    const { deps, api } = makeDeps();
    api.runs = [makeRun({ status: 'failed', error: 'x' })];
    expect((await err(getFindings(deps, findArgs({ run_id: ids.run })))).code).toBe('run_failed');
    api.runs = [makeRun({ status: 'cancelled' })];
    expect((await err(getFindings(deps, findArgs({ run_id: ids.run })))).code).toBe('run_cancelled');
  });

  it('no finished run points at run_agent_on_pr', async () => {
    const { deps, api } = makeDeps();
    api.runs = [];
    const e = await err(getFindings(deps, findArgs()));
    expect(e.code).toBe('no_finished_run');
    expect(e.nextStep).toContain('run_agent_on_pr');
  });

  it('findings carry rationale and suggestion; out_of_scope_dropped is per review', async () => {
    const { deps, api } = makeDeps();
    api.reviews = [makeReview({ out_of_scope_dropped: 4, findings: [makeFinding()] })];
    const out = await getFindings(deps, findArgs());
    expect(out.reviews[0]?.findings[0]).toMatchObject({ rationale: 'Because.', suggestion: 'Fix it.' });
    expect(out.reviews[0]?.out_of_scope_dropped).toBe(4);
  });
});
