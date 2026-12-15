import { describe, it, expect } from 'vitest';
import { parseUnifiedDiff } from '@devdigest/reviewer-core';
import { changesConfirmedSet, type CaseState } from '../src/modules/evals/domain/dataset.js';
import { validateCaseEditorInput } from '../src/modules/evals/domain/validation.js';
import { rollupLastResults, type TrialResult } from '../src/modules/evals/domain/last-results.js';
import {
  deltas,
  metricDrops,
  datasetWarning,
  isSameConfig,
  diffExcerpt,
} from '../src/modules/evals/domain/metrics.js';
import type { EvalConfigSnapshot, EvalMetrics } from '@devdigest/shared';

const st = (over: Partial<CaseState> = {}): CaseState => ({
  name: 'n',
  kind: 'must_find',
  status: 'confirmed',
  file: 'a.ts',
  start_line: 1,
  end_line: 2,
  notes: null,
  ...over,
});

describe('AC-13 / AC-6: which changes bump the dataset version', () => {
  it('AC-13: creating a confirmed case bumps; creating a draft does not', () => {
    expect(changesConfirmedSet(null, st())).toBe(true);
    expect(changesConfirmedSet(null, st({ status: 'draft' }))).toBe(false);
  });
  it('AC-6: confirming a draft bumps', () => {
    expect(changesConfirmedSet(st({ status: 'draft' }), st())).toBe(true);
  });
  it('AC-13: editing a confirmed case bumps (range, kind, file, name); identical does not', () => {
    expect(changesConfirmedSet(st(), st({ end_line: 9 }))).toBe(true);
    expect(changesConfirmedSet(st(), st({ kind: 'must_not_flag' }))).toBe(true);
    expect(changesConfirmedSet(st(), st({ file: 'b.ts' }))).toBe(true);
    expect(changesConfirmedSet(st(), st({ name: 'x' }))).toBe(true);
    expect(changesConfirmedSet(st(), st())).toBe(false);
  });
  it('AC-13: deleting a confirmed case bumps; deleting a draft does not', () => {
    expect(changesConfirmedSet(st(), null)).toBe(true);
    expect(changesConfirmedSet(st({ status: 'draft' }), null)).toBe(false);
  });
  it('AC-6: editing a draft only does not bump', () => {
    expect(changesConfirmedSet(st({ status: 'draft' }), st({ status: 'draft', end_line: 7 }))).toBe(false);
  });
  it('AC-13: nothing to nothing is no change', () => {
    expect(changesConfirmedSet(null, null)).toBe(false);
  });
});

const DIFF = [
  'diff --git a/src/a.ts b/src/a.ts',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -1,4 +1,5 @@',
  ' one',
  '-old two',
  '+new two',
  '+new three',
  ' four',
  ' five',
].join('\n');

describe('AC-9: Case Editor validation', () => {
  const ok = { name: 'case', file: 'src/a.ts', start_line: 2, end_line: 3 };
  it('AC-9: valid input has no errors', () => {
    expect(validateCaseEditorInput(ok, parseUnifiedDiff(DIFF))).toEqual({});
  });
  it('AC-9: missing name -> name error', () => {
    expect(validateCaseEditorInput({ ...ok, name: '   ' }, parseUnifiedDiff(DIFF)).name).toBeTruthy();
  });
  it('AC-9: text that is not a unified diff -> diff error (and no file error on top)', () => {
    const errs = validateCaseEditorInput(ok, parseUnifiedDiff('just some text'));
    expect(errs.diff).toBeTruthy();
    expect(errs.file).toBeUndefined();
  });
  it('AC-9: file absent from the diff -> file error', () => {
    const errs = validateCaseEditorInput({ ...ok, file: 'other.ts' }, parseUnifiedDiff(DIFF));
    expect(errs.file).toBeTruthy();
    expect(errs.diff).toBeUndefined();
  });
  it('AC-9: start_line > end_line -> lines error; equal is fine', () => {
    expect(validateCaseEditorInput({ ...ok, start_line: 5, end_line: 4 }, parseUnifiedDiff(DIFF)).lines).toBeTruthy();
    expect(validateCaseEditorInput({ ...ok, start_line: 4, end_line: 4 }, parseUnifiedDiff(DIFF)).lines).toBeUndefined();
  });
  it('AC-9: several errors are reported at once', () => {
    const errs = validateCaseEditorInput({ ...ok, name: '', start_line: 9, end_line: 1 }, parseUnifiedDiff(DIFF));
    expect(Object.keys(errs).sort()).toEqual(['lines', 'name']);
  });
});

const m = (recall: number | null, precision: number | null, grounding: number | null): EvalMetrics => ({
  recall,
  precision,
  grounding_pass_rate: grounding,
  traces_passed: 1,
  traces_total: 2,
  unlabeled: 0,
  invalid_citations: 0,
});

describe('AC-28: deltas vs the previous done run', () => {
  it('AC-28: latest minus previous per metric', () => {
    const d = deltas(m(0.8, 0.5, 1), m(0.6, 0.75, 1));
    expect(d.recall).toBeCloseTo(0.2);
    expect(d.precision).toBeCloseTo(-0.25);
    expect(d.grounding_pass_rate).toBe(0);
  });
  it('AC-28: null when either side is n/a, or no previous run', () => {
    expect(deltas(m(null, 0.5, 1), m(0.6, 0.5, 1)).recall).toBeNull();
    expect(deltas(m(0.6, 0.5, 1), m(0.6, null, 1)).precision).toBeNull();
    expect(deltas(m(0.6, 0.5, 1), null)).toEqual({ recall: null, precision: null, grounding_pass_rate: null });
  });
});

describe('AC-36: drop detection', () => {
  it('AC-36: names each dropped metric with the drop in percentage points', () => {
    const drops = metricDrops(m(0.7, 0.9, 0.95), m(0.8, 0.9, 1));
    expect(drops).toEqual([
      { metric: 'recall', points: 10 },
      { metric: 'grounding_pass_rate', points: 5 },
    ]);
  });
  it('AC-36: no drop on rise, equal, n/a or missing previous', () => {
    expect(metricDrops(m(0.9, 1, 1), m(0.8, 1, 1))).toEqual([]);
    expect(metricDrops(m(null, 1, 1), m(0.8, 1, 1))).toEqual([]);
    expect(metricDrops(m(0.5, 0.5, 0.5), null)).toEqual([]);
  });
});

describe('AC-35: mixed dataset versions', () => {
  it('AC-35: min and max version when versions differ', () => {
    expect(datasetWarning([{ dataset_version: 3 }, { dataset_version: 1 }, { dataset_version: 2 }])).toEqual({ a: 1, b: 3 });
  });
  it('AC-35: no warning for one version or no points', () => {
    expect(datasetWarning([{ dataset_version: 2 }, { dataset_version: 2 }])).toBeNull();
    expect(datasetWarning([])).toBeNull();
  });
});

describe('AC-39: same config', () => {
  const snap: EvalConfigSnapshot = {
    system_prompt: 'p',
    provider: 'openrouter',
    model: 'x',
    strategy: 'auto',
    repo_intel: true,
    skills: [
      { id: 's1', name: 'S1', body: 'b1' },
      { id: 's2', name: 'S2', body: 'b2' },
    ],
  };
  it('AC-39: equal config (skills in any order, names ignored) is the same', () => {
    expect(isSameConfig(snap, { ...snap, skills: [...snap.skills].reverse() })).toBe(true);
  });
  it('AC-39: a changed prompt, model or skill body is different', () => {
    expect(isSameConfig(snap, { ...snap, system_prompt: 'q' })).toBe(false);
    expect(isSameConfig(snap, { ...snap, model: 'y' })).toBe(false);
    expect(isSameConfig(snap, { ...snap, skills: [snap.skills[0]!] })).toBe(false);
    expect(isSameConfig(snap, { ...snap, skills: [{ id: 's1', name: 'S1', body: 'CHANGED' }, snap.skills[1]!] })).toBe(false);
  });
});

describe('AC-4: diff excerpt of the cited range', () => {
  it('AC-4: returns the diff lines covering the new-side range, with markers', () => {
    // new-side lines: 1 one, 2 new two, 3 new three, 4 four, 5 five
    expect(diffExcerpt(DIFF, 'src/a.ts', 2, 3)).toBe(['-old two', '+new two', '+new three'].join('\n'));
  });
  it('AC-4: single context line', () => {
    expect(diffExcerpt(DIFF, 'src/a.ts', 5, 5)).toBe(' five');
  });
  it('AC-4: unknown file or range outside the hunks -> empty string', () => {
    expect(diffExcerpt(DIFF, 'nope.ts', 1, 2)).toBe('');
    expect(diffExcerpt(DIFF, 'src/a.ts', 90, 95)).toBe('');
  });
});

describe('rollupLastResults', () => {
  const trial = (over: Partial<TrialResult> & { caseId: string; trial: number }): TrialResult => ({
    pass: true, found: true, violated: null, gotFindings: 1, noRepoContext: false, error: null, ...over,
  });

  it('AC-29: a case passes only if every trial passed; the details come from its last trial', () => {
    // Trial 2 is listed first: the rollup must order by trial, not by row order.
    const rows = [
      trial({ caseId: 'c1', trial: 2, pass: true, gotFindings: 3 }),
      trial({ caseId: 'c1', trial: 1, pass: false, gotFindings: 0, found: false }),
      trial({ caseId: 'c2', trial: 1, pass: true }),
    ];
    const out = rollupLastResults('run1', rows, new Set());
    // c1 failed trial 1, so it fails overall, but shows trial 2's findings count.
    expect(out.get('c1')).toMatchObject({ run_id: 'run1', pass: false, found: true, got_findings: 3 });
    // c2 passed its only trial.
    expect(out.get('c2')?.pass).toBe(true);
  });

  it('AC-29/AC-41: a case edited after the run started gets no result', () => {
    const out = rollupLastResults('run1', [trial({ caseId: 'c1', trial: 1 })], new Set(['c1']));
    // The edited case is left out of the map.
    expect(out.has('c1')).toBe(false);
  });
});
