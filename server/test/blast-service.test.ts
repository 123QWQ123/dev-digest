import { describe, it, expect, vi } from 'vitest';
import { BlastService, type BlastRepo } from '../src/modules/blast/service.js';
import { MAX_CALLERS_PER_SYMBOL } from '../src/modules/repo-intel/constants.js';
import type { BlastResult } from '../src/modules/repo-intel/types.js';
import { NotFoundError } from '../src/platform/errors.js';

/** BlastService without a database or index: repository and facade are stubs. */

const result: BlastResult = {
  changedSymbols: [{ file: 'src/ctx.ts', name: 'getContext', kind: 'function' }],
  callers: [
    { file: 'src/r1.ts', symbol: 'reg', viaSymbol: 'getContext', viaFile: 'src/ctx.ts', line: 3, rank: 5 },
  ],
  impactedEndpoints: ['GET /x'],
  factsByFile: { 'src/r1.ts': { endpoints: ['GET /x'], crons: [] } },
  indexedSha: 'sha-1',
  truncated: [],
};

function build(over: { repo?: Partial<BlastRepo>; blast?: BlastResult } = {}) {
  const repo = {
    findPr: vi.fn(async () => ({ id: 'pr-1', repoId: 'repo-1' })),
    listFilePaths: vi.fn(async () => ['src/ctx.ts']),
    ...over.repo,
  } as BlastRepo;
  const getBlastRadius = vi.fn(async () => over.blast ?? result);
  const log = { info: vi.fn() };
  const svc = new BlastService({ repoIntel: { getBlastRadius }, maxCallersPerSymbol: 20, log }, repo);
  return { svc, repo, getBlastRadius, log };
}

describe('BlastService.get', () => {
  it('throws NotFoundError for an unknown / foreign PR and asks nothing else', async () => {
    const { svc, repo, getBlastRadius } = build({ repo: { findPr: vi.fn(async () => undefined) } });
    await expect(svc.get('ws', 'pr-x')).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.listFilePaths).not.toHaveBeenCalled();
    expect(getBlastRadius).not.toHaveBeenCalled();
  });

  it('0 changed files: empty report, the facade is not called', async () => {
    const { svc, getBlastRadius, log } = build({ repo: { listFilePaths: vi.fn(async () => []) } });
    const out = await svc.get('ws', 'pr-1');
    expect(getBlastRadius).not.toHaveBeenCalled();
    expect(out.downstream).toEqual([]);
    expect(out.stats).toEqual({ symbols: 0, callers: 0, endpoints: 0, crons: 0, files: 0 });
    expect(out.degraded).toBe(false);
    expect(log.info).toHaveBeenCalledTimes(1);
  });

  it('exactly one facade call, from the precomputed index only, with the server limit', async () => {
    const { svc, getBlastRadius } = build();
    const out = await svc.get('ws', 'pr-1');
    expect(getBlastRadius).toHaveBeenCalledTimes(1);
    expect(getBlastRadius).toHaveBeenCalledWith('repo-1', ['src/ctx.ts'], { fallback: false });
    expect(out.limits).toEqual({ max_callers_per_symbol: MAX_CALLERS_PER_SYMBOL, depth: 1 });
    expect(out.indexed_sha).toBe('sha-1');
    expect(out.downstream[0]!.endpoints_affected).toEqual(['GET /x']);
  });

  it('logs the counters and the no-reparse message', async () => {
    const { svc, log } = build();
    await svc.get('ws', 'pr-1');
    expect(log.info).toHaveBeenCalledTimes(1);
    const [obj, msg] = log.info.mock.calls[0]!;
    expect(obj).toMatchObject({
      prId: 'pr-1',
      repoId: 'repo-1',
      files: 1,
      degraded: false,
      reason: null,
      symbols: 1,
      callers: 1,
      endpoints: 1,
      crons: 0,
    });
    expect(typeof (obj as { ms: number }).ms).toBe('number');
    expect(msg).toBe('blast radius: read precomputed repo-intel index (no re-parse, no LLM)');
  });

  it('passes a degraded index through', async () => {
    const { svc } = build({
      blast: { changedSymbols: [], callers: [], impactedEndpoints: [], degraded: true, reason: 'no_data' },
    });
    const out = await svc.get('ws', 'pr-1');
    expect(out).toMatchObject({ degraded: true, reason: 'no_data', indexed_sha: null });
  });
});
