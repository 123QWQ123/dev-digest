import { describe, it, expect, vi, afterEach } from 'vitest';
import type { BlastRadiusReport, PrBriefRecord, PrIntent } from '@devdigest/shared';
import { TiktokenTokenizer } from '../src/adapters/tokenizer/index.js';
import { MockLLMProvider } from '../src/adapters/mocks.js';
import { AppError, ConfigError, NotFoundError } from '../src/platform/errors.js';
import { BriefService, type BriefDeps, type BriefRepo } from '../src/modules/brief/service.js';
import type { PrSnapshot } from '../src/modules/brief/repository.js';

const PATCH = '@@ -1,2 +1,4 @@\n a\n+b\n+c\n d';
const snapshot = (over: Partial<PrSnapshot> = {}): PrSnapshot => ({
  prId: 'pr1', repoId: 'repo1', number: 7, title: 'TITLE-SECRET-TEXT', body: 'BODY-SECRET-TEXT', snapshotSha: 'sha-snap',
  headSha: 'sha-head', filesCount: 2,
  files: [
    { path: 'src/a.ts', additions: 2, deletions: 0, patch: PATCH },
    { path: 'logo.png', additions: 0, deletions: 0, patch: null },
  ],
  ...over,
});
const OUT = {
  summary: 'sum',
  risks: [{ kind: 'security', title: 'r', explanation: 'e', severity: 'high', refs: [{ file: 'src/a.ts', start_line: 2, end_line: 3 }] }],
  review_focus: [{ file: 'src/a.ts', line: 2, reason: 'why' }],
};
const intent = (head_sha = 'sha-snap'): PrIntent =>
  ({ pr_id: 'pr1', intent: 'INTENT-TEXT', in_scope: ['x'], out_of_scope: [], head_sha, stale: false }) as unknown as PrIntent;
const blastOk: BlastRadiusReport = {
  changed_symbols: [{ name: 'f', file: 'src/a.ts', kind: 'function' }],
  downstream: [{ symbol: 'f', file: 'src/a.ts', callers: [{ name: 'g', file: 'lib/x.ts', line: 9 }], endpoints_affected: [], crons_affected: [], truncated: false }],
  summary: 'blast', degraded: false, reason: null, indexed_sha: 's',
  stats: { symbols: 1, callers: 1, endpoints: 0, crons: 0, files: 2 }, limits: { max_callers_per_symbol: 5, depth: 1 },
};
const blastEmpty: BlastRadiusReport = { ...blastOk, changed_symbols: [], downstream: [], degraded: true, reason: 'no_data' };

function setup(opts: { snap?: PrSnapshot | undefined; llm?: MockLLMProvider; deps?: Partial<BriefDeps>; stored?: PrBriefRecord } = {}) {
  const llm = opts.llm ?? new MockLLMProvider('openai', { structuredBySchema: { PrBrief: OUT } });
  const upserts: { record: PrBriefRecord; cost: number | null }[] = [];
  const log = { info: vi.fn(), warn: vi.fn() };
  const repo: BriefRepo = {
    prExists: async () => ('snap' in opts ? opts.snap !== undefined : true),
    readSnapshot: async () => ('snap' in opts ? opts.snap : snapshot()),
    getRepo: async () => ({ id: 'repo1', owner: 'o', name: 'n' }),
    getBrief: async () => opts.stored,
    upsertBrief: async (_id, record, cost) => void upserts.push({ record, cost }),
  };
  const resolveModel = vi.fn(async () => ({ provider: 'openai' as const, model: 'gpt-4.1' }));
  const deps: BriefDeps = {
    llm: async () => llm,
    github: async () => { throw new Error('no github'); },
    resolveModel,
    intent: { get: async () => intent() },
    blast: async () => blastOk,
    docs: async () => [],
    countTokens: (t) => Math.ceil(t.length / 4),
    inFlight: new Set(),
    log,
    ...opts.deps,
  };
  return { svc: new BriefService(deps, repo), llm, upserts, log, resolveModel, deps };
}
const calls = (llm: MockLLMProvider) => llm.calls.filter((c) => c.method === 'completeStructured');

afterEach(() => vi.useRealTimers());

describe('BriefService', () => {
  it('AC-1/AC-2: get -> null / stored without touching the LLM; unknown PR -> 404', async () => {
    const a = setup();
    expect(await a.svc.get('w', 'pr1')).toBeNull();
    expect(a.llm.calls).toHaveLength(0);
    const stored = { summary: 'stored' } as PrBriefRecord;
    expect(await setup({ stored }).svc.get('w', 'pr1')).toBe(stored);
    const b = setup({ snap: undefined });
    await expect(b.svc.get('w', 'x')).rejects.toBeInstanceOf(NotFoundError);
    await expect(b.svc.generate('w', 'x')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('AC-5/AC-6/AC-3/AC-45/AC-35: one completeStructured call with the risk_brief model; record bound to the snapshot SHA', async () => {
    const { svc, llm, upserts, resolveModel } = setup();
    const rec = await svc.generate('w', 'pr1');
    expect(resolveModel).toHaveBeenCalledWith('w', 'risk_brief');
    const [call] = calls(llm);
    expect(calls(llm)).toHaveLength(1);
    const req = call!.req as { schemaName: string; model: string; schema: { shape: Record<string, unknown> } };
    expect(req.schemaName).toBe('PrBrief');
    expect(req.model).toBe('gpt-4.1');
    expect(Object.keys(req.schema.shape).sort()).toEqual(['review_focus', 'risks', 'summary']);
    expect(rec.head_sha).toBe('sha-snap'); // not the list head 'sha-head'
    expect(rec).toMatchObject({ provider: 'openai', model: 'gpt-4.1', tokens_in: 100, tokens_out: 50, cost_usd: 0.001 });
    expect(upserts).toHaveLength(1);
    expect(upserts[0]!.cost).toBe(0.001);
    expect(rec.risks.risks[0]!.refs).toEqual([{ file: 'src/a.ts', start_line: 2, end_line: 3 }]);
    expect(rec.file_snapshot).toEqual({ complete: true, files_read: 2, files_total: 2 });
  });

  it('AC-7: the prompt carries file stats incl. the patchless file and no hunk body text', async () => {
    const { svc, llm } = setup();
    await svc.generate('w', 'pr1');
    const text = JSON.stringify((calls(llm)[0]!.req as { messages: unknown }).messages);
    expect(text).toContain('src/a.ts');
    expect(text).toContain('logo.png');
    expect(text).toContain('added-lines:2-3');
    expect(text).not.toContain('+b');
  });

  it('AC-44: request tokens <= 8000, maxRetries 0, a signal; big input is trimmed', async () => {
    const files = Array.from({ length: 2000 }, (_, i) => ({ path: `src/dir/file-number-${i}.ts`, additions: 1, deletions: 0, patch: PATCH }));
    const { svc, llm } = setup({ snap: snapshot({ files, filesCount: 2000 }), deps: { docs: async () => [{ path: 'docs/a.md', text: 'x '.repeat(20000) }] } });
    const rec = await svc.generate('w', 'pr1');
    const req = calls(llm)[0]!.req as { maxRetries: number; signal: AbortSignal; messages: { content: string }[] };
    const tokens = req.messages.reduce((n, m) => n + Math.ceil(m.content.length / 4), 0);
    expect(tokens).toBeLessThanOrEqual(8000);
    expect(req.maxRetries).toBe(0);
    expect(req.signal).toBeInstanceOf(AbortSignal);
    expect(rec.trimmed_inputs).toEqual(expect.arrayContaining(['documents']));
  });

  it('AC-44: real cl100k tokenizer - oversized input trimmed to <= 8000 counted tokens', async () => {
    const tok = new TiktokenTokenizer();
    const sample = '日本語のテキスト 🚀🔥 ünïcödé';
    expect(tok.count(sample)).not.toBe(Math.ceil(sample.length / 4)); // proves the real encoder, not the fallback
    const files = Array.from({ length: 1500 }, (_, i) => ({ path: `src/ディレクトリ/файл-${i}-🚀.ts`, additions: 1, deletions: 0, patch: PATCH }));
    const { svc, llm } = setup({
      snap: snapshot({ title: `T ${sample}`, body: `${sample} `.repeat(3000), files, filesCount: 1500 }),
      deps: {
        countTokens: (t) => tok.count(t),
        intent: { get: async () => ({ ...intent(), intent: `${sample} `.repeat(20) }) },
        docs: async () => [{ path: 'docs/a.md', text: `${sample} lorem ipsum `.repeat(5000) }],
      },
    });
    const rec = await svc.generate('w', 'pr1');
    const req = calls(llm)[0]!.req as { messages: { content: string }[] };
    const full = req.messages.reduce((n, m) => n + tok.count(m.content), 0);
    expect(full).toBeLessThanOrEqual(8000);
    expect(rec.trimmed_inputs.length).toBeGreaterThan(0);
  });

  it('R1-4: stored blast holds only the callers the model saw after a blast_callers trim', async () => {
    const callers = Array.from({ length: 3000 }, (_, i) => ({ name: `caller${i}`, file: `lib/f${i}.ts`, line: i + 1 }));
    const big: BlastRadiusReport = {
      ...blastOk,
      downstream: [{ ...blastOk.downstream[0]!, callers }],
    };
    const { svc, llm } = setup({ deps: { blast: async () => big, docs: async () => [] } });
    const rec = await svc.generate('w', 'pr1');
    expect(rec.trimmed_inputs).toContain('blast_callers');
    const req = calls(llm)[0]!.req as { messages: { content: string }[] };
    const text = req.messages.map((m) => m.content).join('\n');
    const stored = rec.blast!.downstream.flatMap((d) => d.callers);
    expect(stored.length).toBeLessThan(3000);
    expect(stored.length).toBeGreaterThan(0);
    for (const c of stored) expect(text).toContain(c.file);
    expect(text).not.toContain(`lib/f${stored.length}.ts`);
  });

  it('AC-43: still too large -> 422 brief_input_too_large, no model call, nothing stored', async () => {
    const { svc, llm, upserts } = setup({ deps: { countTokens: (t) => t.length * 10 } });
    await expect(svc.generate('w', 'pr1')).rejects.toMatchObject({ code: 'brief_input_too_large', statusCode: 422 });
    expect(llm.calls).toHaveLength(0);
    expect(upserts).toHaveLength(0);
  });

  it('AC-13: missing key -> 422 llm_key_missing, model not called', async () => {
    const { svc, llm } = setup({ deps: { llm: async () => { throw new ConfigError('no key'); } } });
    await expect(svc.generate('w', 'pr1')).rejects.toMatchObject({ code: 'llm_key_missing', statusCode: 422 });
    expect(llm.calls).toHaveLength(0);
  });

  it('AC-11: no intent, no blast data, blast lookup throws -> still generated with missing_inputs', async () => {
    const a = setup({ deps: { intent: { get: async () => null }, blast: async () => blastEmpty } });
    expect((await a.svc.generate('w', 'pr1')).missing_inputs).toEqual(['intent', 'blast']);
    const b = setup({ deps: { blast: async () => { throw new Error('index down'); } } });
    const rec = await b.svc.generate('w', 'pr1');
    expect(rec.missing_inputs).toEqual(['blast']);
    expect(rec.blast).toBeNull();
    expect(rec.intent).toMatchObject({ intent: 'INTENT-TEXT' });
  });

  it('AC-37: intent of another SHA than the snapshot -> used and intent_stale', async () => {
    const { svc, llm } = setup({ deps: { intent: { get: async () => intent('older') } } });
    const rec = await svc.generate('w', 'pr1');
    expect(rec.intent_stale).toBe(true);
    expect(JSON.stringify(calls(llm)[0]!.req)).toContain('INTENT-TEXT');
    expect((await setup().svc.generate('w', 'pr1')).intent_stale).toBe(false);
  });

  it('AC-12/AC-47: provider error with raw output -> 502 fixed message, no details, no leak in the log', async () => {
    const llm = new MockLLMProvider('openai');
    llm.completeStructured = async () => {
      throw new AppError('external_service_error', 'PROVIDER-MESSAGE-LEAK', 502, { raw: 'RAW-OUTPUT-LEAK' });
    };
    const { svc, log, upserts } = setup({ llm });
    const err = await svc.generate('w', 'pr1').catch((e) => e as AppError);
    expect(err).toMatchObject({ code: 'brief_generation_failed', statusCode: 502, message: 'The brief model call failed' });
    expect((err as AppError).details).toBeUndefined();
    const logged = JSON.stringify([...log.info.mock.calls, ...log.warn.mock.calls]);
    expect(logged).not.toContain('LEAK');
    expect(logged).not.toContain('SECRET-TEXT');
    expect(upserts).toHaveLength(0);
  });

  it('AC-47: schema-validation failure -> the log names the category, never the message', async () => {
    const llm = new MockLLMProvider('openai');
    llm.completeStructured = async () => {
      throw new Error('OpenRouter structured output failed schema validation for PrBrief');
    };
    const { svc, log } = setup({ llm });
    await svc.generate('w', 'pr1').catch(() => undefined);
    const [obj, msg] = log.warn.mock.calls[0]!;
    // One failure line whose reason tells a reader WHY it failed without echoing provider text.
    expect(msg).toBe('brief: failed');
    // The fixed category for an invalid structured answer.
    expect(obj).toMatchObject({ errorClass: 'Error', reason: 'schema_validation' });
    // The adapter's phrase itself stays out of the log (AC-47).
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain('structured output failed');
  });

  it('AC-12: timeout -> 502 and the signal is aborted', async () => {
    vi.useFakeTimers();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const llm = new MockLLMProvider('openai', { structuredBySchema: { PrBrief: OUT }, gate });
    const { svc } = setup({ llm });
    const p = svc.generate('w', 'pr1').catch((e) => e as AppError);
    await vi.advanceTimersByTimeAsync(60_001);
    expect(await p).toMatchObject({ code: 'brief_generation_failed', statusCode: 502 });
    expect((calls(llm)[0]!.req as { signal: AbortSignal }).signal.aborted).toBe(true);
    release();
  });

  it('R3-2a: upsert fails after the model call -> exactly one failure line with the known tokens, no success line, no leak', async () => {
    const { log, deps } = setup();
    const repoFail = new BriefService(deps, {
      prExists: async () => true,
      readSnapshot: async () => snapshot(),
      getRepo: async () => ({ id: 'repo1', owner: 'o', name: 'n' }),
      getBrief: async () => undefined,
      upsertBrief: async () => {
        throw new Error('DB-RAW-LEAK');
      },
    });
    const err = await repoFail.generate('w', 'pr1').catch((e) => e as AppError);
    expect(err).toMatchObject({ code: 'brief_generation_failed', statusCode: 502, message: 'The brief model call failed' });
    expect((err as AppError).details).toBeUndefined();
    expect(JSON.stringify({ message: (err as Error).message, details: (err as AppError).details })).not.toContain('LEAK');
    expect(log.info).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalledTimes(1);
    const [obj, msg] = log.warn.mock.calls[0]!;
    expect(msg).toBe('brief: failed');
    // A DB error after the call is not a provider category: the fixed fallback, not its text.
    expect(obj).toMatchObject({ prId: 'pr1', provider: 'openai', errorClass: 'Error', reason: 'unknown', costUsd: 0.001 });
    expect(typeof obj.tokensIn).toBe('number');
    expect(typeof obj.tokensOut).toBe('number');
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain('LEAK');
  });

  it('AC-33: a 2nd generate while one runs -> 409 brief_in_progress, one model call; lock released after', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const llm = new MockLLMProvider('openai', { structuredBySchema: { PrBrief: OUT }, gate });
    const { svc } = setup({ llm });
    const first = svc.generate('w', 'pr1');
    try {
      await vi.waitFor(() => expect(calls(llm)).toHaveLength(1));
      await expect(svc.generate('w', 'pr1')).rejects.toMatchObject({ code: 'brief_in_progress', statusCode: 409 });
      expect(calls(llm)).toHaveLength(1);
    } finally {
      release();
    }
    await first;
    await expect(svc.generate('w', 'pr1')).resolves.toBeDefined();
  });

  it('AC-16: exactly one log line per generation (success, 502, 422 too large), no text', async () => {
    const ok = setup();
    await ok.svc.generate('w', 'pr1');
    expect(ok.log.info).toHaveBeenCalledTimes(1);
    expect(ok.log.warn).not.toHaveBeenCalled();

    const llm = new MockLLMProvider('openai');
    llm.completeStructured = async () => { throw new Error('boom'); };
    const bad = setup({ llm });
    await bad.svc.generate('w', 'pr1').catch(() => undefined);
    expect(bad.log.warn).toHaveBeenCalledTimes(1);
    expect(bad.log.info).not.toHaveBeenCalled();

    const big = setup({ deps: { countTokens: (t) => t.length * 10 } });
    await big.svc.generate('w', 'pr1').catch(() => undefined);
    expect(big.log.warn).toHaveBeenCalledTimes(1);
    // The 422 line carries its own fixed category, so it is not mistaken for a provider failure.
    expect(big.log.warn.mock.calls[0]![0]).toMatchObject({ reason: 'input_too_large' });
    expect(big.log.info).not.toHaveBeenCalled();
    const logged = JSON.stringify([...ok.log.info.mock.calls, ...big.log.warn.mock.calls]);
    expect(logged).not.toContain('SECRET-TEXT');
    expect(logged).not.toContain('INTENT-TEXT');
  });
});
