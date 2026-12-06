import { describe, it, expect } from 'vitest';
import { capCallersPerGroup } from '../src/modules/repo-intel/domain/cap-callers.js';
import type { BlastCallerRow } from '../src/modules/repo-intel/types.js';

const row = (viaSymbol: string, file: string, rank: number): BlastCallerRow => ({
  file,
  symbol: 'fn',
  viaSymbol,
  viaFile: 'src/decl.ts',
  line: 1,
  rank,
});

describe('capCallersPerGroup', () => {
  it('caps each (declaring file, symbol) group separately and keeps order', () => {
    const callers = [
      ...Array.from({ length: 5 }, (_, i) => row('a', `a${i}.ts`, 10 - i)),
      ...Array.from({ length: 2 }, (_, i) => row('b', `b${i}.ts`, 3 - i)),
    ];
    const { kept, capped } = capCallersPerGroup(callers, 3);
    expect(kept.map((c) => c.file)).toEqual(['a0.ts', 'a1.ts', 'a2.ts', 'b0.ts', 'b1.ts']);
    expect(capped).toEqual(['src/decl.ts::a']);
  });

  it('reports nothing capped under the limit', () => {
    expect(capCallersPerGroup([row('a', 'x.ts', 1)], 3)).toEqual({ kept: [row('a', 'x.ts', 1)], capped: [] });
  });
});
