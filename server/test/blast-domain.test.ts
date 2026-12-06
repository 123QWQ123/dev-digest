import { describe, it, expect } from 'vitest';
import { BlastRadius, BlastRadiusReport } from '@devdigest/shared';
import {
  buildBlastReport,
  type BlastSourceCaller,
  type BlastSourceResult,
} from '../src/modules/blast/index.js';
import { MAX_LISTED_SYMBOLS } from '../src/modules/blast/constants.js';

const sym = (name: string, file = 'src/ctx.ts') => ({ file, name, kind: 'function' });
const caller = (
  file: string,
  symbol: string,
  via: string,
  line = 1,
  rank = 10,
  viaFile = 'src/ctx.ts',
): BlastSourceCaller => ({ file, symbol, viaSymbol: via, viaFile, line, rank });

function run(result: Partial<BlastSourceResult>, max = 20, files = 1) {
  return buildBlastReport({
    result: { changedSymbols: [], callers: [], ...result },
    changedFileCount: files,
    maxCallersPerSymbol: max,
  });
}

describe('buildBlastReport', () => {
  it('output satisfies BlastRadiusReport and BlastRadius', () => {
    const out = run({
      changedSymbols: [sym('a')],
      callers: [caller('src/r.ts', 'h', 'a')],
      factsByFile: { 'src/r.ts': { endpoints: ['GET /x'], crons: [] } },
      indexedSha: 'abc',
    });
    expect(BlastRadiusReport.parse(out)).toEqual(out);
    expect(() => BlastRadius.parse(out)).not.toThrow();
    expect(out.indexed_sha).toBe('abc');
    expect(out.limits).toEqual({ max_callers_per_symbol: 20, depth: 1 });
  });

  it('groups by (viaFile, viaSymbol): same symbol name in two files stays two groups', () => {
    const out = run({
      changedSymbols: [sym('get', 'a.ts'), sym('get', 'b.ts')],
      callers: [caller('x.ts', 'f', 'get', 1, 5, 'a.ts'), caller('y.ts', 'g', 'get', 1, 5, 'b.ts')],
    });
    expect(out.downstream.map((d) => [d.file, d.callers.map((c) => c.file)])).toEqual([
      ['a.ts', ['x.ts']],
      ['b.ts', ['y.ts']],
    ]);
  });

  it('drops a caller located in the declaring file', () => {
    const out = run({
      changedSymbols: [sym('a')],
      callers: [caller('src/ctx.ts', 'inner', 'a'), caller('src/r.ts', 'h', 'a')],
    });
    expect(out.downstream[0]!.callers.map((c) => c.file)).toEqual(['src/r.ts']);
  });

  it('dedups (file, name) keeping the minimal line', () => {
    const out = run({
      changedSymbols: [sym('a')],
      callers: [caller('src/r.ts', 'h', 'a', 30), caller('src/r.ts', 'h', 'a', 12)],
    });
    expect(out.downstream[0]!.callers).toEqual([{ name: 'h', file: 'src/r.ts', line: 12 }]);
  });

  it('counts a caller of two symbols once in stats but lists it in both groups', () => {
    const out = run({
      changedSymbols: [sym('a'), sym('b')],
      callers: [caller('src/r.ts', 'h', 'a'), caller('src/r.ts', 'h', 'b')],
    });
    expect(out.downstream).toHaveLength(2);
    expect(out.stats.callers).toBe(1);
  });

  it('sorts callers rank desc, file, line; caps and flags truncated', () => {
    const out = run(
      {
        changedSymbols: [sym('a')],
        callers: [
          caller('b.ts', 'f', 'a', 1, 5),
          caller('a.ts', 'f', 'a', 9, 5),
          caller('c.ts', 'f', 'a', 1, 50),
        ],
      },
      2,
    );
    const d = out.downstream[0]!;
    expect(d.callers.map((c) => c.file)).toEqual(['c.ts', 'a.ts']);
    expect(d.truncated).toBe(true);
  });

  it('marks a group truncated when the facade already capped it', () => {
    const out = run({
      changedSymbols: [sym('a')],
      callers: [caller('r.ts', 'h', 'a')],
      truncated: ['src/ctx.ts::a'],
    });
    expect(out.downstream[0]!.truncated).toBe(true);
  });

  it('keeps endpoints and crons separate, as a union over the group callers', () => {
    const out = run({
      changedSymbols: [sym('a')],
      callers: [caller('r1.ts', 'h', 'a'), caller('r2.ts', 'h', 'a')],
      factsByFile: {
        'r1.ts': { endpoints: ['GET /x'], crons: ['0 * * * *'] },
        'r2.ts': { endpoints: ['GET /x', 'POST /y'], crons: [] },
      },
    });
    const d = out.downstream[0]!;
    expect(d.endpoints_affected).toEqual(['GET /x', 'POST /y']);
    expect(d.crons_affected).toEqual(['0 * * * *']);
    expect(out.stats).toMatchObject({ endpoints: 2, crons: 1 });
  });

  it('orders groups by best rank, then caller count, then symbol; skips groups without callers', () => {
    const out = run({
      changedSymbols: [sym('a'), sym('b'), sym('c'), sym('z')],
      callers: [
        caller('1.ts', 'f', 'b', 1, 10),
        caller('2.ts', 'f', 'b', 1, 9),
        caller('3.ts', 'f', 'a', 1, 10),
        caller('4.ts', 'f', 'c', 1, 99),
      ],
    });
    expect(out.downstream.map((d) => d.symbol)).toEqual(['c', 'b', 'a']);
  });

  it('lists changed symbols with downstream first and caps the list but not stats', () => {
    const many = Array.from({ length: MAX_LISTED_SYMBOLS + 5 }, (_, i) => sym(`s${String(i).padStart(3, '0')}`));
    const out = run({ changedSymbols: many, callers: [caller('r.ts', 'h', 's104')] });
    expect(out.changed_symbols).toHaveLength(MAX_LISTED_SYMBOLS);
    expect(out.changed_symbols[0]!.name).toBe('s104');
    expect(out.stats.symbols).toBe(MAX_LISTED_SYMBOLS + 5);
  });

  it('passes degraded/reason through and words the summaries distinctly', () => {
    const partial = run({
      changedSymbols: [sym('a')],
      callers: [caller('r.ts', 'h', 'a')],
      degraded: true,
      reason: 'index_partial',
    });
    expect(partial).toMatchObject({ degraded: true, reason: 'index_partial' });
    expect(partial.summary).toContain('partial');
    expect(partial.downstream).toHaveLength(1);

    const off = run({ degraded: true, reason: 'flag_off' });
    expect(off.summary).toContain('unavailable');

    const none = run({ changedSymbols: [sym('a')] });
    expect(none.summary).toContain('no callers');
    expect(none.degraded).toBe(false);
    expect(none.reason).toBeNull();
    expect(none.indexed_sha).toBeNull();

    expect(run({}, 20, 0).summary).toContain('No changed files');
    expect(run({}).summary).toContain('No indexed symbols');
  });
});
