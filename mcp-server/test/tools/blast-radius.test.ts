import { describe, expect, it } from 'vitest';
import { ToolError } from '../../src/domain/errors.js';
import { GetBlastRadiusArgs, GetBlastRadiusOutput } from '../../src/domain/schemas.js';
import { getBlastRadius } from '../../src/tools/get-blast-radius.js';
import { ids, makeBlast, makeDeps } from '../support.js';

const args = (over: Record<string, unknown> = {}) => GetBlastRadiusArgs.parse({ repo: 'acme/api', pr: 3, ...over });
const BUDGET = 36_000;

describe('get_blast_radius', () => {
  it('returns exactly the route map for a demo-sized fixture (12 callers, nothing cut)', async () => {
    const { deps, api } = makeDeps();
    api.blast = makeBlast(12);
    const out = await getBlastRadius(deps, args());

    const { summary, degraded, reason, indexed_sha, stats, limits, changed_symbols, downstream } = api.blast;
    expect(out).toEqual({
      repo: 'acme/api',
      pr: 3,
      summary,
      degraded,
      reason,
      indexed_sha,
      stats,
      limits,
      changed_symbols,
      downstream,
      truncated: false,
    });
    expect(out.downstream[0]?.callers).toHaveLength(12);
    expect(GetBlastRadiusOutput.safeParse(out).success).toBe(true);
    // refreshes the PR like the other tools, then reads the route once
    expect(api.calls.refreshPull).toEqual([[ids.pr]]);
    expect(api.calls.getBlastRadius).toEqual([[ids.pr]]);
  });

  it('keeps callers up to the server limit (20) rather than a lower MCP cap', async () => {
    const { deps, api } = makeDeps();
    api.blast = makeBlast(20);
    expect((await getBlastRadius(deps, args())).downstream[0]?.callers).toHaveLength(20);
  });

  it('unknown PR or repo throws a ToolError with a next step and never reads the map', async () => {
    const { deps, api } = makeDeps();
    const err = await getBlastRadius(deps, args({ pr: 9999 })).catch((e) => e);
    expect(err).toBeInstanceOf(ToolError);
    expect(err).toMatchObject({ code: 'pr_not_found' });
    expect(err.nextStep.length).toBeGreaterThan(0);
    await expect(getBlastRadius(deps, args({ repo: 'nope/none' }))).rejects.toMatchObject({ code: 'repo_not_imported' });
    await expect(getBlastRadius(deps, args({ repo: 'bad' }))).rejects.toBeInstanceOf(ToolError);
    expect(api.calls.getBlastRadius).toHaveLength(0);
  });

  it.each([
    ['index_partial', /Resync/],
    ['index_failed', /Resync/],
    ['no_data', /not been indexed/],
    ['flag_off', /REPO_INTEL_ENABLED/],
    ['repo_too_large', /too large/],
  ] as const)('degraded %s gives a next_step', async (reason, re) => {
    const { deps, api } = makeDeps();
    api.blast = makeBlast(2, { degraded: true, reason });
    const out = await getBlastRadius(deps, args());
    expect(out.degraded).toBe(true);
    expect(out.reason).toBe(reason);
    expect(out.next_step).toMatch(re);
    expect(out.truncated).toBe(false);
  });

  it('a clean report has no next_step', async () => {
    const { deps } = makeDeps();
    expect((await getBlastRadius(deps, args())).next_step).toBeUndefined();
  });

  it('strips control characters from repository-derived names', async () => {
    const { deps, api } = makeDeps();
    const b = makeBlast(1);
    b.downstream[0]!.callers[0]!.name = '\u001b[31mevil\u0007';
    b.downstream[0]!.endpoints_affected = ['GET /x\u0000'];
    api.blast = b;
    const out = await getBlastRadius(deps, args());
    expect(out.downstream[0]?.callers[0]?.name).toBe('evil');
    expect(out.downstream[0]?.endpoints_affected).toEqual(['GET /x']);
  });

  it('worst case stays under the output budget and says so', async () => {
    const { deps, api } = makeDeps();
    const long = (n: number) => 'x'.repeat(n);
    const group = (i: number) => ({
      symbol: `sym${i}${long(150)}`,
      file: `p/${long(250)}${i}`,
      callers: Array.from({ length: 20 }, (_, j) => ({ name: long(190), file: long(290), line: j + 1 })),
      endpoints_affected: Array.from({ length: 10 }, () => long(190)),
      crons_affected: [],
      truncated: true,
    });
    api.blast = makeBlast(1, {
      downstream: Array.from({ length: 80 }, (_, i) => group(i)),
      changed_symbols: Array.from({ length: 300 }, (_, i) => ({ name: `s${i}`, file: 'f.ts', kind: 'function' })),
    });
    const out = await getBlastRadius(deps, args());
    expect(JSON.stringify(out).length).toBeLessThan(BUDGET);
    expect(out.truncated).toBe(true);
    expect(out.next_step).toMatch(/studio/);
    expect(out.downstream.length).toBeLessThanOrEqual(50);
    expect(out.changed_symbols.length).toBeLessThanOrEqual(100);
  });

  it('caps at 50 groups / 100 symbols even when the size is small', async () => {
    const { deps, api } = makeDeps();
    api.blast = makeBlast(1, {
      downstream: Array.from({ length: 60 }, (_, i) => ({ symbol: `s${i}`, file: 'f.ts', callers: [], endpoints_affected: [], crons_affected: [], truncated: false })),
      changed_symbols: Array.from({ length: 120 }, (_, i) => ({ name: `s${i}`, file: 'f.ts', kind: 'function' })),
    });
    const out = await getBlastRadius(deps, args());
    expect(out.downstream).toHaveLength(50);
    expect(out.changed_symbols).toHaveLength(100);
    expect(out.truncated).toBe(true);
  });
});
