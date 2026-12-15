import { describe, it, expect, vi, afterEach } from 'vitest';
import { EvalCaseCreate, EvalRunStart } from '@devdigest/shared';
import type { EvalConfigSnapshot, EvalMetrics, EvalRunDetail, Finding, GitClient, PrIntent, Review } from '@devdigest/shared';
import type { AgentRow, SkillRow } from '../src/db/rows.js';
import { MockLLMProvider } from '../src/adapters/mocks.js';
import { ConfigError, ConflictError, ExternalServiceError, NotFoundError } from '../src/platform/errors.js';
import { EvalsService, type EvalsAgents } from '../src/modules/evals/service.js';
import { EvalRunExecutor, type EvalContextBuilder } from '../src/modules/evals/run-executor.js';
import { EvalInputError } from '../src/modules/evals/errors.js';
import { caseCreateInputError, datasetHash, toSnapshotCase } from '../src/modules/evals/helpers.js';
import { metricsToColumns } from '../src/modules/evals/repository/runs.repo.js';
import {
  RunInProgressError,
  type CompleteRunInput,
  type CreateRunInput,
  type EvalsStore,
  type ExecutionRun,
  type FindingForCase,
  type NewCase,
  type StoredCase,
} from '../src/modules/evals/ports.js';

const WS = 'ws1';
const AGENT = 'agent1';
const PATCH = '@@ -1,1 +1,2 @@\n export const a = 1;\n+export const b = 2;';
const DIFF = `diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n${PATCH}`;

/** A finding the mock model returns: cites src/a.ts line 2, which is in the diff. */
const FINDING: Finding = {
  id: 'f-out', severity: 'WARNING', category: 'bug', title: 'b is unused', file: 'src/a.ts',
  start_line: 2, end_line: 2, rationale: 'r', suggestion: null, confidence: 0.9, kind: 'finding', scope: null,
};
const review = (findings: Finding[]): Review => ({ verdict: 'comment', summary: 's', score: 70, findings });

const finding = (over: Partial<FindingForCase> = {}): FindingForCase => ({
  findingId: 'fi1', agentId: AGENT, prId: 'pr1', title: 'b is unused', file: 'src/a.ts', startLine: 2, endLine: 2,
  severity: 'WARNING', category: 'bug', acceptedAt: new Date(), dismissedAt: null, ...over,
});

/** In-memory EvalsStore: enough behaviour (dataset counter, unique running run) for the use cases. */
class FakeStore implements EvalsStore {
  findings = new Map<string, FindingForCase>([['fi1', finding()]]);
  prFiles: { path: string; patch: string | null }[] = [{ path: 'src/a.ts', patch: PATCH }];
  cases = new Map<string, StoredCase>();
  version = 0;
  runs = new Map<string, ExecutionRun & { error?: string; metrics?: CompleteRunInput; datasetVersion: number; datasetHash: string; agentVersion: number }>();
  agentGone = false;
  seq = 0;
  async findingForCase(_w: string, id: string) { return this.findings.get(id); }
  async getPrFiles() { return this.prFiles; }
  pullBody: string | null = null;
  async getPull() { return { id: 'pr1', repoId: 'repo1', number: 1, title: 't', author: 'a', body: this.pullBody, base: 'main', headSha: 'sha1' }; }
  async getRepo() { return { owner: 'o', name: 'n' }; }
  async confirmedSnapshot() { return { cases: [...this.cases.values()].filter((c) => c.status === 'confirmed'), datasetVersion: this.version }; }
  async listCases() { return [...this.cases.values()]; }
  async getCase(_w: string, id: string) { return this.cases.get(id); }
  private insert(input: NewCase): StoredCase {
    const c: StoredCase = {
      id: `case${++this.seq}`, workspaceId: WS, ownerId: input.ownerId, name: input.name, kind: input.kind,
      status: input.status, sourceFindingId: input.sourceFindingId ?? null, prId: input.prId ?? null, file: input.file,
      startLine: input.startLine, endLine: input.endLine, severity: input.severity ?? null, category: input.category ?? null,
      title: input.title ?? null, notes: input.notes ?? null, inputDiff: input.inputDiff, createdAt: new Date(), updatedAt: new Date(),
    };
    this.cases.set(c.id, c);
    return c;
  }
  async createCase(_w: string, input: NewCase, bump: boolean) { if (bump) this.version++; return this.insert(input); }
  async createFromFinding(_w: string, input: NewCase, bump: boolean) {
    const existing = [...this.cases.values()].find((c) => c.sourceFindingId === input.sourceFindingId);
    if (existing) return { case: existing, created: false };
    if (bump) this.version++;
    return { case: this.insert(input), created: true };
  }
  async updateCase(_w: string, id: string, v: Parameters<EvalsStore['updateCase']>[2], bump: boolean) {
    const c = this.cases.get(id);
    if (!c) return undefined;
    Object.assign(c, v);
    if (bump) this.version++;
    return c;
  }
  async deleteCase(_w: string, id: string, bump: boolean) { if (bump) this.version++; return this.cases.delete(id); }
  async datasetVersion() { return this.version; }
  async lastResults() { return new Map(); }
  async caseCounts() {
    const confirmed = [...this.cases.values()].filter((c) => c.status === 'confirmed').length;
    return new Map([[AGENT, { total: this.cases.size, confirmed }]]);
  }
  async createRunning(_w: string, input: CreateRunInput) {
    if ([...this.runs.values()].some((r) => r.status === 'running')) throw new RunInProgressError();
    const id = `run${++this.seq}`;
    this.runs.set(id, { id, workspaceId: WS, agentId: input.agentId, status: 'running', trials: input.trials, config: input.config,
      cases: input.cases, datasetVersion: input.datasetVersion, datasetHash: input.datasetHash, agentVersion: input.agentVersion });
    return id;
  }
  async getExecutionRun(id: string) { return this.runs.get(id); }
  async agentIdOfRun(id: string) { return this.agentGone ? null : (this.runs.get(id)?.agentId ?? null); }
  async completeRun(id: string, input: CompleteRunInput) { const r = this.runs.get(id)!; r.status = 'done'; r.metrics = input; }
  async failRun(id: string, error: string) { const r = this.runs.get(id)!; r.status = 'failed'; r.error = error; }
  async failOrphanedRuns() { return 0; }
  async listRuns() { return []; }
  runDetails = new Map<string, EvalRunDetail>();
  async getRunDetail(_w: string, id: string) { return this.runDetails.get(id); }
  async recentRuns() { return []; }
  async latestDonePerAgent() { return new Map(); }
}

const agentRow = (over: Partial<AgentRow> = {}): AgentRow => ({
  id: AGENT, workspaceId: WS, name: 'Agent', description: '', provider: 'openai', model: 'gpt-4.1', systemPrompt: 'PROMPT',
  outputSchema: null, strategy: 'single-pass', ciFailOn: 'never', repoIntel: true, enabled: true, version: 3, createdBy: null,
  createdAt: new Date(), ...over,
});

const skillRow = (): SkillRow => ({
  id: 'sk1', workspaceId: WS, name: 'skill', description: '', type: 'custom', source: 'manual', body: 'BODY', enabled: true,
  version: 1, evidenceFiles: null, createdAt: new Date(), updatedAt: new Date(),
});

const GIT_FAIL: Pick<GitClient, 'diff'> = { diff: async () => { throw new Error('no clone'); } };

function setup(opts: {
  llm?: MockLLMProvider; store?: FakeStore; contexts?: EvalContextBuilder; agent?: AgentRow | null;
  git?: Pick<GitClient, 'diff'>; intent?: PrIntent | null;
} = {}) {
  const store = opts.store ?? new FakeStore();
  const llm = opts.llm ?? new MockLLMProvider('openai', { structuredBySchema: { Review: review([FINDING]) } });
  const built: { pull: unknown; skills: unknown }[] = [];
  const contexts: EvalContextBuilder = opts.contexts ?? {
    build: async (input) => {
      built.push({ pull: input.pull, skills: input.skills });
      return { llm, skills: input.skills ?? [], projectContext: { included: [], entries: [], totalTokens: 0 }, task: 'task', repoContext: input.pull !== undefined };
    },
  };
  const log = { info: vi.fn(), error: vi.fn() };
  const executor = new EvalRunExecutor(store, contexts, { get: async () => opts.intent ?? null }, log);
  const gate: { release: () => void; wait: Promise<void> } = (() => {
    let release = () => {};
    const wait = new Promise<void>((r) => (release = r));
    return { release, wait };
  })();
  const executed: Promise<void>[] = [];
  const holdExecutor = { execute: (id: string) => { const p = gate.wait.then(() => executor.execute(id)); executed.push(p); return p; } };
  const agents = {
    getById: async (_w: string, id: string) => (id === AGENT && opts.agent !== null ? (opts.agent ?? agentRow()) : undefined),
    list: async () => [agentRow()],
    listEnabled: async () => [agentRow(), agentRow({ id: 'agent2', name: 'No cases' })],
    effectiveSkills: async () => [{ skill: skillRow(), order: 0, enabled: true }],
    promoteConfig: vi.fn<EvalsAgents['promoteConfig']>(async () => ({ version: 4 })),
  } satisfies EvalsAgents;
  const svc = new EvalsService({ agents, executor: holdExecutor, git: opts.git ?? GIT_FAIL, log }, store);
  const settle = async () => { gate.release(); await Promise.all(executed); };
  return { svc, store, llm, built, agents, settle, log };
}

const editorBody = (over: Partial<EvalCaseCreate> = {}): EvalCaseCreate => ({
  name: 'Manual case', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2, ...over,
});
/** A done run detail as the store returns it. */
const runDetail = (over: Partial<EvalRunDetail> & { id: string }): EvalRunDetail => ({
  agent_id: AGENT, agent_name: 'Agent', status: 'done', error: null, trials: 1, agent_version: 3, model: 'gpt-4.1',
  provider: 'openai', dataset_version: 1, dataset_hash: null, started_at: '2026-12-01T10:00:00Z', finished_at: null, cost_usd: null,
  metrics: null, config: null, results: [], ...over,
});
/** The body every run route gets for `{}`: trials defaults to 1. */
const ONE_TRIAL = EvalRunStart.parse({});

/** The error a rejected call threw, narrowed to EvalInputError (fails the test if it is anything else). */
async function inputErrorOf(call: Promise<unknown>): Promise<EvalInputError> {
  const err = await call.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(err instanceof EvalInputError)) throw new Error(`expected EvalInputError, got ${String(err)}`);
  return err;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('EvalsService — cases', () => {
  it('AC-1: accepted finding -> must_find confirmed with the diff snapshot, dataset bumped', async () => {
    const { svc, store } = setup();
    const { record, created } = await svc.createFromFinding(WS, 'fi1');
    expect(created).toBe(true);
    expect(record).toMatchObject({ kind: 'must_find', status: 'confirmed', source_finding_id: 'fi1', file: 'src/a.ts', start_line: 2, end_line: 2, name: 'b is unused' });
    expect([...store.cases.values()][0]!.inputDiff).toContain('+export const b = 2;');
    expect(store.version).toBe(1);
  });

  it('AC-2: dismissed finding -> must_not_flag draft, not part of the dataset', async () => {
    const { svc, store } = setup();
    store.findings.set('fi2', finding({ findingId: 'fi2', acceptedAt: null, dismissedAt: new Date() }));
    const { record } = await svc.createFromFinding(WS, 'fi2');
    expect(record).toMatchObject({ kind: 'must_not_flag', status: 'draft' });
    expect(store.version).toBe(0);
  });

  it('AC-4: preview shows the case-to-be with a diff excerpt and saves nothing', async () => {
    const { svc, store } = setup();
    const p = await svc.preview(WS, 'fi1');
    expect(p).toMatchObject({ kind: 'must_find', status: 'confirmed', severity: 'WARNING', category: 'bug' });
    expect(p.diff_excerpt).toContain('+export const b = 2;');
    expect(store.cases.size).toBe(0);
  });

  it('AC-5: undecided -> 409, missing -> 404, no stored diff -> 409 "not available"', async () => {
    const { svc, store } = setup();
    store.findings.set('fi3', finding({ findingId: 'fi3', acceptedAt: null }));
    await expect(svc.createFromFinding(WS, 'fi3')).rejects.toThrow(new ConflictError('Finding is neither accepted nor dismissed'));
    await expect(svc.preview(WS, 'nope')).rejects.toBeInstanceOf(NotFoundError);
    store.prFiles = [{ path: 'img.png', patch: null }];
    const err = await svc.preview(WS, 'fi1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as Error).message).toMatch(/not available/);
  });

  it('AC-48: a second call for the same finding returns the existing case', async () => {
    const { svc, store } = setup();
    const first = await svc.createFromFinding(WS, 'fi1');
    const second = await svc.createFromFinding(WS, 'fi1');
    expect(second.created).toBe(false);
    expect(second.record.id).toBe(first.record.id);
    expect(store.cases.size).toBe(1);
  });

  it('AC-6/AC-13: confirming a draft bumps the dataset; a draft-only edit does not', async () => {
    const { svc, store } = setup();
    store.findings.set('fi2', finding({ findingId: 'fi2', acceptedAt: null, dismissedAt: new Date() }));
    const { record } = await svc.createFromFinding(WS, 'fi2');
    await svc.patchCase(WS, record.id, { name: 'renamed draft' });
    expect(store.version).toBe(0);
    await svc.patchCase(WS, record.id, { status: 'confirmed' });
    expect(store.version).toBe(1);
    await svc.patchCase(WS, record.id, { name: 'renamed confirmed' });
    expect(store.version).toBe(2);
  });

  it('AC-7: edit and delete are persisted; unknown case -> 404', async () => {
    const { svc, store } = setup();
    const { record } = await svc.createFromFinding(WS, 'fi1');
    const edited = await svc.patchCase(WS, record.id, { start_line: 1, end_line: 2, notes: 'n' });
    expect(edited).toMatchObject({ start_line: 1, end_line: 2, notes: 'n' });
    await svc.deleteCase(WS, record.id);
    expect(store.cases.size).toBe(0);
    await expect(svc.deleteCase(WS, record.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('AC-8: a Case Editor case is confirmed and has no source finding', async () => {
    const { svc, store } = setup();
    const rec = await svc.createFromEditor(WS, AGENT, editorBody());
    expect(rec).toMatchObject({ status: 'confirmed', kind: 'must_find', source_finding_id: null, pr_id: null });
    expect(store.version).toBe(1);
  });

  it('AC-9: editor input that is not a diff / file not in diff / start > end -> 400 with the field', async () => {
    const { svc } = setup();
    const fieldsOf = async (over: Partial<EvalCaseCreate>) => {
      const err = await inputErrorOf(svc.createFromEditor(WS, AGENT, editorBody(over)));
      expect(err.statusCode).toBe(400);
      return (err.details as { fields: Record<string, string> }).fields;
    };
    expect(await fieldsOf({ diff: 'not a diff' })).toHaveProperty('diff');
    expect(await fieldsOf({ file: 'src/other.ts' })).toHaveProperty('file');
    expect(await fieldsOf({ start_line: 5, end_line: 2 })).toHaveProperty('lines');
  });

  it('AC-9: a body failing its route schema reports every broken field at once (shape + diff rules)', () => {
    const body = { ...editorBody({ diff: 'not a diff' }), name: '  ' };
    const parsed = EvalCaseCreate.safeParse(body);
    if (parsed.success) throw new Error('the blank name must fail the schema');
    const err = caseCreateInputError(parsed.error.issues, body);
    // A blank name is a shape error; "not a diff" passes the shape and is caught by the diff rules.
    expect(err.statusCode).toBe(400);
    expect(Object.keys((err.details as { fields: Record<string, string> }).fields).sort()).toEqual(['diff', 'name']);
  });
});

describe('EvalsService — runs', () => {
  async function withCase(ctx = setup()) {
    await ctx.svc.createFromEditor(WS, AGENT, editorBody());
    return ctx;
  }

  it('AC-10: start returns 202-style id, run is running, trials default 1', async () => {
    const ctx = await withCase();
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    expect(ctx.store.runs.get(id)).toMatchObject({ status: 'running', trials: 1 });
    await ctx.settle();
  });

  it('AC-11: trials 0 / 6 and "no confirmed cases" -> 400, no run created', async () => {
    const ctx = await withCase();
    // Out-of-range trials never reach the service: the route schema rejects them (400 in evals.it).
    expect([0, 6].map((trials) => EvalRunStart.safeParse({ trials }).success)).toEqual([false, false]);
    const empty = setup();
    const err = await inputErrorOf(empty.svc.startRun(WS, AGENT, ONE_TRIAL));
    expect(err.statusCode).toBe(400);
    expect(ctx.store.runs.size + empty.store.runs.size).toBe(0);
  });

  it('AC-13: the run stores the dataset version and a sha256 hash that changes with the cases', async () => {
    const ctx = await withCase();
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    const run = ctx.store.runs.get(id)!;
    expect(run.datasetVersion).toBe(1);
    expect(run.datasetHash).toMatch(/^[0-9a-f]{64}$/);
    const other = [{ ...toSnapshotCase([...ctx.store.cases.values()][0]!), name: 'changed' }];
    expect(datasetHash(other)).not.toBe(run.datasetHash);
    await ctx.settle();
  });

  it('AC-6: only confirmed cases are in the run snapshot (a draft is left out)', async () => {
    const ctx = await withCase();
    ctx.store.findings.set('fi2', finding({ findingId: 'fi2', acceptedAt: null, dismissedAt: new Date() }));
    await ctx.svc.createFromFinding(WS, 'fi2');
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    expect(ctx.store.runs.get(id)!.cases).toHaveLength(1);
    await ctx.settle();
  });

  it('AC-19: a second run while one is running -> 409 "Run already in progress", no new run', async () => {
    const ctx = await withCase();
    await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    await expect(ctx.svc.startRun(WS, AGENT, ONE_TRIAL)).rejects.toThrow(new ConflictError('Run already in progress'));
    expect(ctx.store.runs.size).toBe(1);
    await ctx.settle();
  });

  it('AC-12: editing/deleting a case after start does not change the run (it uses the snapshot)', async () => {
    const ctx = await withCase();
    const { id } = await ctx.svc.startRun(WS, AGENT, { trials: 2 });
    const caseId = [...ctx.store.cases.keys()][0]!;
    await ctx.svc.patchCase(WS, caseId, { name: 'edited after start' });
    await ctx.svc.deleteCase(WS, caseId);
    await ctx.settle();
    const run = ctx.store.runs.get(id)!;
    expect(run.status).toBe('done');
    expect(run.metrics!.results.map((r) => r.caseId)).toEqual([caseId, caseId]);
    expect(ctx.llm.calls.filter((c) => c.method === 'completeStructured')).toHaveLength(2);
  });

  it('AC-15: a done run stores averaged metrics, per trial results and the summed cost', async () => {
    const ctx = await withCase();
    const { id } = await ctx.svc.startRun(WS, AGENT, { trials: 2 });
    await ctx.settle();
    const { metrics, costUsd, results } = ctx.store.runs.get(id)!.metrics!;
    expect(results.map((r) => [r.trial, r.pass, r.found])).toEqual([[1, true, true], [2, true, true]]);
    expect(metrics).toMatchObject({ recall: 1, precision: 1, grounding_pass_rate: 1, traces_passed: 1, traces_total: 1 });
    expect(costUsd).toBeCloseTo(0.002, 6); // 2 trials x 0.001 from the mock
  });

  it('AC-14: a PR-linked case gets repo context; a manual case is marked no repo context', async () => {
    const ctx = setup();
    await ctx.svc.createFromFinding(WS, 'fi1'); // linked to pr1
    await ctx.svc.createFromEditor(WS, AGENT, editorBody({ name: 'manual' }));
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    await ctx.settle();
    const rows = ctx.store.runs.get(id)!.metrics!.results;
    const byName = (n: string) => ctx.store.runs.get(id)!.cases.find((c) => c.name === n)!.id;
    expect(rows.find((r) => r.caseId === byName('b is unused'))!.noRepoContext).toBe(false);
    expect(rows.find((r) => r.caseId === byName('manual'))!.noRepoContext).toBe(true);
    expect(ctx.built.map((b) => b.pull !== undefined).sort()).toEqual([false, true]);
  });

  it('AC-16: missing key -> failed with our readable reason (no stack)', async () => {
    const contexts: EvalContextBuilder = {
      build: async () => { throw new ConfigError('OPENAI_API_KEY is not configured\n    at stack'); },
    };
    const ctx = setup({ contexts });
    await ctx.svc.createFromEditor(WS, AGENT, editorBody());
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    await ctx.settle();
    const run = ctx.store.runs.get(id)!;
    // Every case-trial errored, so the run itself failed.
    expect(run.status).toBe('failed');
    // Our own config message is shown, first line only.
    expect(run.error).toBe('Every case failed: OPENAI_API_KEY is not configured');
  });

  it('AC-16: provider error text is never stored on the run or its rows', async () => {
    const llm = new MockLLMProvider('openai');
    llm.completeStructured = async () => {
      throw new ExternalServiceError('UPSTREAM-LEAK raw provider body', { raw: 'RAW-LEAK' });
    };
    const ctx = setup({ llm });
    await ctx.svc.createFromEditor(WS, AGENT, editorBody());
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    await ctx.settle();
    const run = ctx.store.runs.get(id)!;
    // A provider failure becomes the fixed sentence, still readable.
    expect(run.error).toBe('Every case failed: The model call failed');
    // Nothing of the provider's text reaches what the UI reads.
    expect(JSON.stringify(run)).not.toContain('LEAK');
  });

  it('AC-16: a hung model call fails the run at the 30-minute deadline instead of staying running', async () => {
    vi.useFakeTimers();
    const llm = new MockLLMProvider('openai', { gate: new Promise<void>(() => {}) });
    const ctx = setup({ llm });
    await ctx.svc.createFromEditor(WS, AGENT, editorBody());
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    const done = ctx.settle();
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 1);
    await done;
    // The run ends on time with the deadline reason, which releases the per-agent running lock.
    expect(ctx.store.runs.get(id)).toMatchObject({ status: 'failed', error: 'Run exceeded the 30-minute deadline' });
  });

  it('AC-16: agent deleted mid-run -> failed "Agent was deleted"', async () => {
    const ctx = await withCase();
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    ctx.store.agentGone = true;
    await ctx.settle();
    expect(ctx.store.runs.get(id)).toMatchObject({ status: 'failed', error: 'Agent was deleted' });
  });

  it('AC-18: run-all starts agents with confirmed cases and names the skipped ones', async () => {
    const ctx = await withCase();
    const res = await ctx.svc.runAll(WS);
    expect(res.started.map((s) => s.agent_id)).toEqual([AGENT]);
    expect(res.skipped).toEqual([{ agent_id: 'agent2', agent_name: 'No cases', reason: 'No confirmed eval cases to run' }]);
    await ctx.settle();
  });

  it('AC-39/AC-38: promote is refused while the run config equals the current one', async () => {
    const ctx = await withCase();
    const config: EvalConfigSnapshot = { system_prompt: 'PROMPT', provider: 'openai', model: 'gpt-4.1', strategy: 'single-pass', repo_intel: true, skills: [{ id: 'sk1', name: 'skill', body: 'BODY' }] };
    const detail = (over: Partial<EvalConfigSnapshot>) => runDetail({ id: 'r1', config: { ...config, ...over } });
    ctx.store.runDetails.set('r1', detail({}));
    await expect(ctx.svc.promote(WS, 'r1')).rejects.toThrow(new ConflictError('Already the current config'));
    ctx.store.runDetails.set('r1', detail({ system_prompt: 'NEW PROMPT' }));
    expect(await ctx.svc.promote(WS, 'r1')).toEqual({ version: 4 });
    expect(ctx.agents.promoteConfig).toHaveBeenCalledWith(WS, AGENT, expect.objectContaining({ systemPrompt: 'NEW PROMPT', skillIds: ['sk1'] }));
  });

  it('AC-37/AC-39: compare puts the newer run in `b`, gives deltas, prompts, a dataset warning and promotable', async () => {
    const ctx = await withCase();
    const metrics = (recall: number): EvalMetrics => ({ recall, precision: 1, grounding_pass_rate: 1, traces_passed: 1, traces_total: 1, unlabeled: 0, invalid_citations: 0 });
    const config = (system_prompt: string): EvalConfigSnapshot => ({ system_prompt, provider: 'openai', model: 'gpt-4.1', strategy: 'single-pass', repo_intel: true, skills: [{ id: 'sk1', name: 'skill', body: 'BODY' }] });
    const run = (id: string, at: string, recall: number, prompt: string, dataset_version: number) =>
      runDetail({ id, started_at: at, config: config(prompt), metrics: metrics(recall), dataset_version });
    ctx.store.runDetails.set('old', run('old', '2026-12-01T10:00:00Z', 0.5, 'OLD PROMPT', 1));
    ctx.store.runDetails.set('new', run('new', '2026-12-02T10:00:00Z', 0.75, 'PROMPT', 2));
    const cmp = await ctx.svc.compare(WS, 'new', 'old'); // requested in reverse order
    expect(cmp.a.id).toBe('old');
    expect(cmp.b.id).toBe('new');
    expect(cmp.deltas.recall).toBeCloseTo(0.25, 6);
    expect([cmp.prompt_a, cmp.prompt_b]).toEqual(['OLD PROMPT', 'PROMPT']);
    expect(cmp.dataset_warning).toEqual({ a: 1, b: 2 });
    // `new` carries the agent's current config -> nothing to promote.
    expect(cmp.promotable).toBe(false);
    expect(cmp.promote_hint).toBe('Already the current config');
  });
});

describe('EvalsService — review fixes', () => {
  const twoCases = async (ctx: ReturnType<typeof setup>) => {
    await ctx.svc.createFromEditor(WS, AGENT, editorBody({ name: 'find', kind: 'must_find' }));
    await ctx.svc.createFromEditor(WS, AGENT, editorBody({ name: 'quiet', kind: 'must_not_flag', start_line: 1, end_line: 1 }));
  };

  it('AC-15: an errored case-trial counts as failed and metrics agree with the stored rows', async () => {
    const llm = new MockLLMProvider('openai', { structuredBySchema: { Review: review([FINDING]) } });
    let n = 0;
    // The 2nd case (must_not_flag) fails to build its context.
    const contexts: EvalContextBuilder = {
      build: async (input) => {
        if (++n === 2) throw new Error('boom');
        return { llm, skills: input.skills ?? [], projectContext: { included: [], entries: [], totalTokens: 0 }, task: 't', repoContext: false };
      },
    };
    const ctx = setup({ llm, contexts });
    await twoCases(ctx);
    const { id } = await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    await ctx.settle();
    const done = ctx.store.runs.get(id)!.metrics!;
    // The errored row stores the fixed sentence (never the raw text) and is never a pass.
    expect(done.results.filter((r) => r.error === 'The model call failed').map((r) => r.pass)).toEqual([false]);
    expect(done.metrics).toMatchObject({ traces_passed: 1, traces_total: 2 });
  });

  it('AC-14: a PR-linked case sends the PR description and the stored intent to the model', async () => {
    const store = new FakeStore();
    store.pullBody = 'PR-BODY-MARKER';
    const intent: PrIntent = {
      intent: 'INTENT-MARKER', in_scope: ['a'], out_of_scope: [], confidence: 'high', head_sha: 'sha1', pr_id: 'pr1',
      provider: 'openai', model: 'gpt-4.1', derived_at: '2026-12-01T10:00:00Z', sources: [], stale: false,
    };
    const ctx = setup({ store, intent });
    await ctx.svc.createFromFinding(WS, 'fi1');
    await ctx.svc.startRun(WS, AGENT, ONE_TRIAL);
    await ctx.settle();
    const sent = JSON.stringify(ctx.llm.calls.map((c) => c.req));
    expect(sent).toContain('PR-BODY-MARKER');
    expect(sent).toContain('INTENT-MARKER');
  });

  it('AC-1: the case diff is built like a real review (git first) and must contain the finding file', async () => {
    const gitDiff = `diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n${PATCH}\n`;
    const files = [{ path: 'src/a.ts', additions: 1, deletions: 0, hunks: [] }];
    const ok = setup({ git: { diff: async () => ({ raw: gitDiff, files }) } });
    ok.store.prFiles = []; // pr_files alone would have been "not available"
    const { record } = await ok.svc.createFromFinding(WS, 'fi1');
    expect(ok.store.cases.get(record.id)!.inputDiff).toBe(gitDiff);

    // pr_files holds only another file: the finding's file is missing -> refuse.
    const bad = setup();
    bad.store.prFiles = [{ path: 'src/other.ts', patch: PATCH }];
    const err = await bad.svc.createFromFinding(WS, 'fi1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as Error).message).toMatch(/not available/);
  });

  it('AC-18: run-all names an agent whose start is refused with the reason', async () => {
    const ctx = setup();
    // Counts say there are confirmed cases, but the snapshot is empty (cases deleted in between).
    ctx.store.caseCounts = async () => new Map([[AGENT, { total: 1, confirmed: 1 }]]);
    const res = await ctx.svc.runAll(WS);
    expect(res.started).toEqual([]);
    expect(res.skipped).toEqual(expect.arrayContaining([{ agent_id: AGENT, agent_name: 'Agent', reason: 'No confirmed eval cases to run' }]));
  });

  it('AC-15: trial means are stored unrounded', () => {
    const cols = metricsToColumns({ recall: 1, precision: 1, grounding_pass_rate: 1, traces_passed: 2.5, traces_total: 3, unlabeled: 0.5, invalid_citations: 1.5 });
    expect([cols.tracesPassed, cols.unlabeled, cols.invalidCitations]).toEqual([2.5, 0.5, 1.5]);
  });
});
