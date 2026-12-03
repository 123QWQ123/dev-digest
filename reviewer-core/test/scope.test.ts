import { describe, it, expect } from 'vitest';
import type { Finding } from '@devdigest/shared';
import { applyScopeFilter } from '../src/index.js';

function f(id: string, p: Partial<Finding>): Finding {
  return {
    id,
    severity: 'WARNING',
    category: 'style',
    title: id,
    file: 'a.ts',
    start_line: 1,
    end_line: 1,
    rationale: 'r',
    confidence: 0.5,
    scope: null,
    ...p,
  };
}

const ids = (xs: Finding[]) => xs.map((x) => x.id);

describe('applyScopeFilter', () => {
  it('keeps in / null findings untouched', () => {
    const r = applyScopeFilter([f('a', { scope: 'in' }), f('b', { scope: null })]);
    expect(ids(r.kept)).toEqual(['a', 'b']);
    expect(r.dropped).toEqual([]);
  });

  it('never drops an out CRITICAL', () => {
    const r = applyScopeFilter([f('c', { scope: 'out', severity: 'CRITICAL' }), f('w', { scope: 'out' })]);
    expect(ids(r.kept)).toEqual(['c']);
    expect(r.dropped.map((d) => d.finding.id)).toEqual(['w']);
    expect(r.dropped[0]?.reason).toBe('out_of_scope');
  });

  it.each(['security', 'bug'] as const)('never drops an out %s WARNING', (category) => {
    const r = applyScopeFilter([f('x', { scope: 'out', category }), f('y', { scope: 'out' })]);
    expect(ids(r.kept)).toEqual(['x']);
    expect(ids(r.dropped.map((d) => d.finding))).toEqual(['y']);
  });

  it('drops out WARNING/SUGGESTION and keeps in-scope ones, order preserved', () => {
    const r = applyScopeFilter([
      f('1', { scope: 'in' }),
      f('2', { scope: 'out', severity: 'WARNING' }),
      f('3', { scope: 'in' }),
      f('4', { scope: 'out', severity: 'SUGGESTION' }),
      f('5', { scope: 'out', severity: 'CRITICAL' }),
    ]);
    expect(ids(r.kept)).toEqual(['1', '3', '5']);
    expect(r.dropped).toHaveLength(2);
  });

  it('keeps the single most serious out finding when all would be dropped', () => {
    const r = applyScopeFilter([
      f('s', { scope: 'out', severity: 'SUGGESTION', confidence: 0.9 }),
      f('w1', { scope: 'out', severity: 'WARNING', confidence: 0.4 }),
      f('w2', { scope: 'out', severity: 'WARNING', confidence: 0.8 }),
      f('in', { scope: 'in' }),
    ]);
    expect(ids(r.kept)).toEqual(['w2', 'in']);
    expect(ids(r.dropped.map((d) => d.finding))).toEqual(['s', 'w1']);
  });

  it('no out findings → nothing happens', () => {
    expect(applyScopeFilter([]).kept).toEqual([]);
  });
});
