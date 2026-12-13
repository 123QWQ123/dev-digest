import { describe, it, expect } from 'vitest';
import {
  overlaps,
  scoreTrial,
  averageTrials,
  type SnapshotCase,
  type CaseTrialInput,
} from '../src/modules/evals/domain/scoring.js';
import { MockLLMProvider } from '../src/adapters/mocks.js';

const mf = (id: string, file: string, s: number, e: number): SnapshotCase => ({
  id,
  kind: 'must_find',
  file,
  start_line: s,
  end_line: e,
});
const mn = (id: string, file: string, s: number, e: number): SnapshotCase => ({
  id,
  kind: 'must_not_flag',
  file,
  start_line: s,
  end_line: e,
});
const f = (file: string, s: number, e = s) => ({ file, start_line: s, end_line: e });
const trial = (grounded: ReturnType<typeof f>[] = [], dropped: string[] = []): CaseTrialInput => ({
  grounded,
  dropped: dropped.map((reason) => ({ reason })),
});

describe('AC-20: must_find is found on same file + overlapping inclusive range', () => {
  it('AC-20: touching single lines overlap (10-10 vs 10-12)', () => {
    expect(overlaps(f('a.ts', 10, 10), f('a.ts', 10, 12))).toBe(true);
    expect(overlaps(f('a.ts', 12, 15), f('a.ts', 10, 12))).toBe(true);
  });
  it('AC-20: adjacent but disjoint ranges do not overlap (9 vs 10-12)', () => {
    expect(overlaps(f('a.ts', 9, 9), f('a.ts', 10, 12))).toBe(false);
    expect(overlaps(f('a.ts', 13, 14), f('a.ts', 10, 12))).toBe(false);
  });
  it('AC-20: a different file never overlaps; a/ and b/ prefixes are ignored', () => {
    expect(overlaps(f('b.ts', 10), f('a.ts', 10))).toBe(false);
    expect(overlaps(f('b/src/x.ts', 5), f('src/x.ts', 5))).toBe(true);
    expect(overlaps(f('a/src/x.ts', 5), f('b/src/x.ts', 5))).toBe(true);
  });
  it('AC-20: case is found only with an overlapping grounded finding', () => {
    const hit = scoreTrial([mf('c1', 'a.ts', 10, 12)], [trial([f('a.ts', 12)])]);
    const miss = scoreTrial([mf('c1', 'a.ts', 10, 12)], [trial([f('a.ts', 20)])]);
    expect(hit.cases[0]).toMatchObject({ found: true, violated: null, pass: true });
    expect(miss.cases[0]).toMatchObject({ found: false, pass: false });
  });
});

describe('AC-21: must_not_flag violated by an overlapping grounded finding', () => {
  it('AC-21: overlap violates, no overlap does not', () => {
    const bad = scoreTrial([mn('c1', 'a.ts', 5, 8)], [trial([f('a.ts', 8)])]);
    const ok = scoreTrial([mn('c1', 'a.ts', 5, 8)], [trial([f('a.ts', 9), f('b.ts', 6)])]);
    expect(bad.cases[0]).toMatchObject({ violated: true, found: null, pass: false });
    expect(ok.cases[0]).toMatchObject({ violated: false, pass: true });
  });
});

describe('AC-22: recall', () => {
  it('AC-22: found / all must_find', () => {
    const s = scoreTrial(
      [mf('a', 'a.ts', 1, 2), mf('b', 'b.ts', 1, 2), mn('c', 'c.ts', 1, 2)],
      [trial([f('a.ts', 1)]), trial([]), trial([])],
    );
    expect(s.recall).toBeCloseTo(0.5);
  });
  it('AC-22: n/a (null), not 0 or 1, when the snapshot has no must_find', () => {
    const s = scoreTrial([mn('c', 'c.ts', 1, 2)], [trial([])]);
    expect(s.recall).toBeNull();
  });
});

describe('AC-23: precision from labeled findings only', () => {
  it('AC-23: matched / (matched + violated)', () => {
    const s = scoreTrial(
      [mf('a', 'a.ts', 1, 2), mf('b', 'b.ts', 1, 2), mn('c', 'c.ts', 1, 2)],
      [trial([f('a.ts', 1)]), trial([f('b.ts', 2)]), trial([f('c.ts', 1)])],
    );
    expect(s.precision).toBeCloseTo(2 / 3);
  });
  it('AC-23: n/a (null) when denominator is 0', () => {
    const s = scoreTrial(
      [mf('a', 'a.ts', 1, 2), mn('c', 'c.ts', 1, 2)],
      [trial([]), trial([])],
    );
    expect(s.precision).toBeNull();
  });
});

describe('AC-24: unlabeled counter', () => {
  it('AC-24: findings overlapping no expectation of their case are counted and do not change precision', () => {
    const cases = [mf('a', 'a.ts', 1, 2)];
    const clean = scoreTrial(cases, [trial([f('a.ts', 1)])]);
    const noisy = scoreTrial(cases, [trial([f('a.ts', 1), f('a.ts', 50), f('z.ts', 3)])]);
    expect(clean.unlabeled).toBe(0);
    expect(noisy.unlabeled).toBe(2);
    expect(noisy.precision).toBe(clean.precision);
  });
});

describe('AC-25: grounding pass rate', () => {
  it('AC-25: grounded / (grounded + invalid citations), out_of_scope excluded', () => {
    const s = scoreTrial(
      [mf('a', 'a.ts', 1, 2)],
      [trial([f('a.ts', 1), f('a.ts', 2), f('a.ts', 3)], ['bad citation', 'out_of_scope', 'out_of_scope'])],
    );
    expect(s.invalidCitations).toBe(1);
    expect(s.grounding).toBeCloseTo(3 / 4);
  });
  it('AC-25: n/a (null) when nothing grounded and nothing invalid', () => {
    const s = scoreTrial([mf('a', 'a.ts', 1, 2)], [trial([], ['out_of_scope'])]);
    expect(s.grounding).toBeNull();
    expect(s.invalidCitations).toBe(0);
  });
});

describe('AC-26: case pass and traces passed', () => {
  it('AC-26: passed cases / cases in the snapshot', () => {
    const s = scoreTrial(
      [mf('a', 'a.ts', 1, 2), mf('b', 'b.ts', 1, 2), mn('c', 'c.ts', 1, 2)],
      [trial([f('a.ts', 1)]), trial([]), trial([])],
    );
    expect(s.cases.map((c) => c.pass)).toEqual([true, false, true]);
    expect(s.tracesPassed).toBe(2);
    expect(s.tracesTotal).toBe(3);
  });
});

describe('AC-27: scoring is deterministic and makes no LLM call', () => {
  it('AC-27: same input -> deep-equal output; the LLM spy sees 0 calls', () => {
    const llm = new MockLLMProvider();
    const cases = [mf('a', 'a.ts', 1, 5), mn('b', 'b.ts', 2, 3)];
    const input = [trial([f('a.ts', 3), f('q.ts', 1)], ['x']), trial([f('b.ts', 9)])];
    const one = scoreTrial(cases, input);
    const two = scoreTrial(cases, input);
    expect(two).toEqual(one);
    expect(averageTrials([one, one])).toEqual(averageTrials([two, two]));
    expect(llm.calls.length).toBe(0);
  });
});

describe('averageTrials', () => {
  it('means non-null ratios, null when all null, counters averaged to 1 decimal', () => {
    const a = scoreTrial([mf('a', 'a.ts', 1, 2)], [trial([f('a.ts', 1), f('x.ts', 1)])]);
    const b = scoreTrial([mf('a', 'a.ts', 1, 2)], [trial([f('x.ts', 1)])]);
    const avg = averageTrials([a, b]);
    expect(avg.recall).toBeCloseTo(0.5);
    expect(avg.precision).toBe(1); // trial b is n/a and is skipped
    expect(avg.traces_passed).toBe(0.5);
    expect(avg.traces_total).toBe(1);
    expect(avg.unlabeled).toBe(1);
    const n = scoreTrial([mn('c', 'c.ts', 1, 2)], [trial([])]);
    expect(averageTrials([n, n]).recall).toBeNull();
  });
});
