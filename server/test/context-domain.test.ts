import { describe, it, expect } from 'vitest';
import {
  isContextDoc,
  docTypeFor,
  resolveEffective,
  applyBudget,
  sumTokens,
  decideReindex,
} from '../src/modules/context/domain.js';

const ROOTS = ['specs', 'docs', 'insights'];

describe('context domain', () => {
  it('AC-1: matches only md under the configured roots at any depth', () => {
    expect(isContextDoc('specs/a.md', ROOTS)).toBe(true);
    expect(isContextDoc('server/specs/deep/x.md', ROOTS)).toBe(true);
    expect(isContextDoc('docs/a.txt', ROOTS)).toBe(false);
    expect(isContextDoc('README.md', ROOTS)).toBe(false);
    expect(isContextDoc('src/a.md', ROOTS)).toBe(false);
    expect(isContextDoc('node_modules/x/docs/b.md', ROOTS)).toBe(false);
    expect(isContextDoc('vendor/docs/c.md', ROOTS)).toBe(false);
    expect(isContextDoc('.git/docs/d.md', ROOTS)).toBe(false);
    expect(isContextDoc('adr/x.md', ROOTS)).toBe(false);
    expect(isContextDoc('adr/x.md', ['adr'])).toBe(true);
  });

  it('AC-2: type is nearest specs/docs/insights ancestor', () => {
    expect(docTypeFor('docs/specs/b.md', ROOTS)).toBe('specs');
    expect(docTypeFor('docs/adr/c.md', ROOTS)).toBe('docs');
    expect(docTypeFor('server/specs/a.md', ROOTS)).toBe('specs');
    expect(docTypeFor('insights/x.md', ROOTS)).toBe('insights');
    expect(docTypeFor('README.md', ROOTS)).toBeNull();
  });

  it('AC-12: agent docs first, then effective skills in skill order, dedup at first position', () => {
    const out = resolveEffective({ name: 'Agent', paths: ['a.md', 'b.md'] }, [
      { name: 'S1', paths: ['b.md', 'c.md'] },
      { name: 'S2', paths: ['a.md', 'd.md'] },
    ]);
    expect(out).toEqual([
      { path: 'a.md', source: { kind: 'agent', name: 'Agent' } },
      { path: 'b.md', source: { kind: 'agent', name: 'Agent' } },
      { path: 'c.md', source: { kind: 'skill', name: 'S1' } },
      { path: 'd.md', source: { kind: 'skill', name: 'S2' } },
    ]);
  });

  it('AC-12: a skill-only list has no agent', () => {
    expect(resolveEffective(null, [{ name: 'S', paths: ['x.md'] }])).toEqual([
      { path: 'x.md', source: { kind: 'skill', name: 'S' } },
    ]);
  });

  const src = { kind: 'agent' as const, name: 'A' };
  const doc = (path: string, tokens: number, missing = false) => ({ path, tokens, missing, source: src });

  it('AC-13: budget 8000, [5000,4000,2000] → included, over_budget, included', () => {
    const out = applyBudget([doc('a', 5000), doc('b', 4000), doc('c', 2000)], 8000);
    expect(out.map((e) => e.status)).toEqual(['included', 'over_budget', 'included']);
    expect(out[1]!.tokens).toBe(4000);
  });

  it('AC-13: a missing doc is marked missing and not counted against the budget', () => {
    const out = applyBudget([doc('a', 5000), doc('gone', 0, true), doc('c', 3000)], 8000);
    expect(out.map((e) => e.status)).toEqual(['included', 'missing', 'included']);
  });

  it('AC-16: budget 0 drops every doc', () => {
    const out = applyBudget([doc('a', 10), doc('b', 20)], 0);
    expect(out.map((e) => e.status)).toEqual(['over_budget', 'over_budget']);
  });

  it('AC-9: sumTokens ignores missing docs', () => {
    expect(sumTokens([{ tokens: 10, missing: false }, { tokens: 99, missing: true }, { tokens: 5, missing: false }])).toBe(15);
  });

  describe('decideReindex', () => {
    const base = { activeJobId: null, lastStartMs: null, nowMs: 100_000, windowMs: 30_000 };

    it('AC-23: starts when nothing ran before', () => {
      expect(decideReindex(base)).toEqual({ kind: 'start' });
    });

    it('AC-23: throttles inside 30 s with the seconds left (rounded up)', () => {
      expect(decideReindex({ ...base, lastStartMs: 90_000 })).toEqual({ kind: 'throttled', retryAfterS: 20 });
      expect(decideReindex({ ...base, lastStartMs: 70_500 })).toEqual({ kind: 'throttled', retryAfterS: 1 });
    });

    it('AC-23: starts again at exactly 30 s', () => {
      expect(decideReindex({ ...base, lastStartMs: 70_000 })).toEqual({ kind: 'start' });
    });

    it('AC-17: an active job is joined, and wins over the throttle', () => {
      expect(decideReindex({ ...base, activeJobId: 'job-1' })).toEqual({ kind: 'join', jobId: 'job-1' });
      expect(decideReindex({ ...base, activeJobId: 'job-1', lastStartMs: 99_000 })).toEqual({
        kind: 'join',
        jobId: 'job-1',
      });
    });
  });
});
