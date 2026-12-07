/**
 * RepoIntelService.getBlastRadius — precomputed-index path (`fallback:false`),
 * index-state → reason mapping, `index_partial`, `viaFile`, per-group cap.
 * No Postgres: the repository is a stub.
 */
import { describe, it, expect } from 'vitest';
import { RepoIntelService, type RepoIntelServiceDeps } from '../src/modules/repo-intel/service.js';
import type { RepoIntelRepository, ResolvedCallerRow } from '../src/modules/repo-intel/repository.js';
import type { IndexState, DegradedReason } from '../src/modules/repo-intel/types.js';
import { MAX_CALLERS_PER_SYMBOL } from '../src/modules/repo-intel/constants.js';

function state(over: Partial<IndexState>): IndexState {
  return {
    repoId: 'r1',
    status: 'full',
    filesIndexed: 3,
    filesSkipped: 0,
    durationMs: 1,
    lastIndexedSha: 'sha-1',
    indexerVersion: 2,
    updatedAt: new Date(),
    ...over,
  };
}

function build(opts: { flag?: boolean; state: IndexState | null; callers?: ResolvedCallerRow[] }) {
  const calls = { codeIndex: 0, basics: 0 };
  const container = {
    config: { repoIntelEnabled: opts.flag ?? true },
    codeIndex: {
      symbols: async () => {
        calls.codeIndex += 1;
        return [];
      },
      references: async () => {
        calls.codeIndex += 1;
        return [];
      },
    },
  };
  const repo = {
    getRepoBasics: async () => {
      calls.basics += 1;
      return null;
    },
    tryGetIndexState: async () => opts.state,
    getSymbolRows: async (_: string, paths: string[]) =>
      paths.includes('src/ctx.ts')
        ? [
            { path: 'src/ctx.ts', name: 'getContext', kind: 'function', startLine: 1, endLine: 9, exported: true, signature: null },
            { path: 'src/ctx.ts', name: 'other', kind: 'function', startLine: 10, endLine: 19, exported: true, signature: null },
          ]
        : [],
    getResolvedCallers: async () => opts.callers ?? [],
    getFileFacts: async (_: string, files: string[]) =>
      files.map((f) => ({ filePath: f, endpoints: ['GET /x'], crons: [] })),
  } as unknown as RepoIntelRepository;
  const svc = new RepoIntelService(container as unknown as RepoIntelServiceDeps, repo);
  return { svc, calls };
}

const caller = (n: number, via = 'getContext', declFile = 'src/ctx.ts'): ResolvedCallerRow => ({
  fromPath: `src/routes/r${n}.ts`,
  declFile,
  toSymbol: via,
  line: n + 1,
  rank: 1000 - n,
});

describe('getBlastRadius { fallback: false }', () => {
  it('never touches codeIndex or the clone, whatever the state', async () => {
    for (const st of [null, state({ status: 'failed' }), state({ status: 'degraded' }), state({ status: 'full' })]) {
      const { svc, calls } = build({ state: st });
      await svc.getBlastRadius('r1', ['src/ctx.ts'], { fallback: false });
      expect(calls.codeIndex).toBe(0);
      expect(calls.basics).toBe(0);
    }
    const off = build({ flag: false, state: state({}) });
    await off.svc.getBlastRadius('r1', ['src/ctx.ts'], { fallback: false });
    expect(off.calls.codeIndex + off.calls.basics).toBe(0);
  });

  it.each<[string, boolean, IndexState | null, DegradedReason]>([
    ['flag off', false, state({}), 'flag_off'],
    ['no state', true, null, 'no_data'],
    ['failed', true, state({ status: 'failed' }), 'index_failed'],
    ['degraded with reason', true, state({ status: 'degraded', degraded: true, degradedReason: 'repo_too_large' }), 'repo_too_large'],
    ['degraded without reason', true, state({ status: 'degraded' }), 'no_data'],
  ])('maps %s → degraded/%s', async (_n, flag, st, reason) => {
    const { svc } = build({ flag, state: st });
    const r = await svc.getBlastRadius('r1', ['src/ctx.ts'], { fallback: false });
    expect(r.degraded).toBe(true);
    expect(r.reason).toBe(reason);
    expect(r.callers).toEqual([]);
  });

  it('full index: not degraded, carries indexedSha and viaFile', async () => {
    const { svc } = build({ state: state({}), callers: [caller(1), caller(2)] });
    const r = await svc.getBlastRadius('r1', ['src/ctx.ts'], { fallback: false });
    expect(r.degraded).toBe(false);
    expect(r.reason).toBeUndefined();
    expect(r.indexedSha).toBe('sha-1');
    expect(r.callers.map((c) => c.viaFile)).toEqual(['src/ctx.ts', 'src/ctx.ts']);
    expect(r.factsByFile?.['src/routes/r1.ts']?.endpoints).toEqual(['GET /x']);
  });

  it('partial index still returns data, tagged index_partial', async () => {
    const { svc } = build({ state: state({ status: 'partial' }), callers: [caller(1)] });
    const r = await svc.getBlastRadius('r1', ['src/ctx.ts'], { fallback: false });
    expect(r.degraded).toBe(true);
    expect(r.reason).toBe('index_partial');
    expect(r.callers).toHaveLength(1);
    expect(r.indexedSha).toBe('sha-1');
  });

  it('caps callers per (viaFile, viaSymbol) group, not globally', async () => {
    const many = Array.from({ length: MAX_CALLERS_PER_SYMBOL + 5 }, (_, i) => caller(i));
    const few = [100, 101, 102].map((n) => caller(n, 'other'));
    const { svc } = build({ state: state({}), callers: [...many, ...few] });
    const r = await svc.getBlastRadius('r1', ['src/ctx.ts'], { fallback: false });
    expect(r.callers.filter((c) => c.viaSymbol === 'getContext')).toHaveLength(MAX_CALLERS_PER_SYMBOL);
    expect(r.callers.filter((c) => c.viaSymbol === 'other')).toHaveLength(3);
    expect(r.truncated).toEqual(['src/ctx.ts::getContext']);
    // best-ranked kept
    expect(r.callers.some((c) => c.file === 'src/routes/r0.ts')).toBe(true);
    expect(r.callers.some((c) => c.file === `src/routes/r${MAX_CALLERS_PER_SYMBOL + 4}.ts`)).toBe(false);
  });

  it('skips unresolved (null decl_file) rows', async () => {
    const { svc } = build({
      state: state({}),
      callers: [{ ...caller(1), declFile: null }, caller(2)],
    });
    const r = await svc.getBlastRadius('r1', ['src/ctx.ts'], { fallback: false });
    expect(r.callers.map((c) => c.file)).toEqual(['src/routes/r2.ts']);
  });
});

describe('getBlastRadius default (fallback: true)', () => {
  it('keeps the old behaviour: no state → falls back, degraded/no_data', async () => {
    const { svc } = build({ state: null });
    const r = await svc.getBlastRadius('r1', ['src/ctx.ts']);
    expect(r.degraded).toBe(true);
    expect(r.reason).toBe('no_data');
  });
});
