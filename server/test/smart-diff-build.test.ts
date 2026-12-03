/** `buildSmartDiff` — pure grouping + finding_lines; output must satisfy the contract. */
import { describe, it, expect } from 'vitest';
import { SmartDiff } from '@devdigest/shared';
import { buildSmartDiff, ROLE_ORDER } from '../src/modules/smart-diff/index.js';

const f = (path: string, additions = 1, deletions = 0) => ({ path, additions, deletions });
const fd = (file: string, startLine: number, dismissed = false) => ({ file, startLine, dismissed });

describe('buildSmartDiff', () => {
  it('always emits 5 groups in role order, empty ones included', () => {
    const out = buildSmartDiff([f('src/a.ts')], []);
    expect(out.groups.map((g) => g.role)).toEqual([...ROLE_ORDER]);
    expect(ROLE_ORDER).toEqual(['core', 'tests', 'wiring', 'docs', 'boilerplate']);
    expect(out.groups.map((g) => g.files.length)).toEqual([1, 0, 0, 0, 0]);
  });

  it('keeps input order inside a group and puts files in their role', () => {
    const out = buildSmartDiff(
      [f('src/b.ts'), f('pnpm-lock.yaml'), f('src/a.ts'), f('src/a.test.ts')],
      [],
    );
    expect(out.groups[0]!.files.map((x) => x.path)).toEqual(['src/b.ts', 'src/a.ts']);
    expect(out.groups[1]!.files.map((x) => x.path)).toEqual(['src/a.test.ts']);
    expect(out.groups[4]!.files.map((x) => x.path)).toEqual(['pnpm-lock.yaml']);
  });

  it('collects finding_lines per file: unique, ascending; 2 findings in 1 file = 2 lines', () => {
    const out = buildSmartDiff(
      [f('src/a.ts'), f('src/b.ts')],
      [fd('src/a.ts', 30), fd('src/a.ts', 10), fd('src/a.ts', 30)],
    );
    const [a, b] = out.groups[0]!.files;
    expect(a!.finding_lines).toEqual([10, 30]);
    expect(b!.finding_lines).toEqual([]);
  });

  it('excludes dismissed findings and ignores unknown paths', () => {
    const out = buildSmartDiff(
      [f('src/a.ts')],
      [fd('src/a.ts', 5, true), fd('src/a.ts', 7), fd('src/ghost.ts', 1)],
    );
    expect(out.groups[0]!.files[0]!.finding_lines).toEqual([7]);
  });

  it('sums total_lines, leaves splits empty, omits pseudocode, passes the contract', () => {
    const out = buildSmartDiff([f('a.ts', 3, 2), f('b.md', 10, 5)], [fd('a.ts', 1)]);
    expect(out.split_suggestion).toEqual({ too_big: false, total_lines: 20, proposed_splits: [] });
    expect(out.groups[0]!.files[0]).not.toHaveProperty('pseudocode_summary');
    expect(() => SmartDiff.parse(out)).not.toThrow();
  });
});
