import { describe, it, expect } from 'vitest';
import { parseUnifiedDiff } from '@devdigest/reviewer-core';
import { changesConfirmedSet, type CaseState } from '../src/modules/evals/domain/dataset.js';
import { validateCaseEditorInput } from '../src/modules/evals/domain/validation.js';
import { pickLastResult, rollupLastResults, type LastResultCandidate, type TrialResult } from '../src/modules/evals/domain/last-results.js';
import {
  deltas,
  metricDrops,
  datasetWarning,
  isSameConfig,
  diffExcerpt,
} from '../src/modules/evals/domain/metrics.js';
import { checkOutcome, failedCheck } from '../src/modules/evals/domain/case-check.js';
import { defaultHostId, hostOptions, skillRunConfig, type HostCandidate } from '../src/modules/evals/domain/skill-host.js';
import type { EvalCaseLastResult, EvalConfigSnapshot, EvalMetrics } from '@devdigest/shared';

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

const RUN_AT = new Date('2026-12-15T10:00:00Z');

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
    const out = rollupLastResults('run1', rows, new Set(), RUN_AT);
    // c1 failed trial 1, so it fails overall, but shows trial 2's findings count.
    expect(out.get('c1')).toMatchObject({ run_id: 'run1', pass: false, found: true, got_findings: 3 });
    // c2 passed its only trial.
    expect(out.get('c2')?.pass).toBe(true);
  });

  it('AC-29/AC-41: a case edited after the run started gets no result', () => {
    const out = rollupLastResults('run1', [trial({ caseId: 'c1', trial: 1 })], new Set(['c1']), RUN_AT);
    // The edited case is left out of the map.
    expect(out.has('c1')).toBe(false);
  });
});

const result = (over: Partial<EvalCaseLastResult>): EvalCaseLastResult => ({
  source: 'run', run_id: 'run1', pass: true, found: true, violated: null, got_findings: 1, no_repo_context: false,
  error: null, duration_ms: null, cost_usd: null, started_at: '2026-12-15T10:00:00.000Z', ...over,
});
const at = (iso: string, over: Partial<EvalCaseLastResult>): LastResultCandidate => ({
  result: result({ started_at: iso, ...over }),
  startedAt: new Date(iso),
});

describe('pickLastResult (single-case run, S6 section G)', () => {
  const CASE_OLD = new Date('2026-12-15T09:00:00Z');
  const run = at('2026-12-15T10:00:00Z', { source: 'run' });
  const check = at('2026-12-15T11:00:00Z', { source: 'check', run_id: null, pass: false });

  it('S6/AC-52: a check that started after the run wins', () => {
    // The check (11:00) is newer than the run (10:00).
    expect(pickLastResult(run, check, CASE_OLD)?.source).toBe('check');
  });

  it('S6/AC-52: a run that started after the check wins', () => {
    const newerRun = at('2026-12-15T12:00:00Z', { source: 'run' });
    expect(pickLastResult(newerRun, check, CASE_OLD)?.source).toBe('run');
  });

  it('S6/AC-52: a tie goes to the check', () => {
    const sameTime = at('2026-12-15T10:00:00Z', { source: 'check', run_id: null });
    expect(pickLastResult(run, sameTime, CASE_OLD)?.source).toBe('check');
  });

  it('S6/AC-52: a case edited after both started shows never run (null)', () => {
    // Edited at 13:00, after the run (10:00) and the check (11:00) started.
    expect(pickLastResult(run, check, new Date('2026-12-15T13:00:00Z'))).toBeNull();
  });

  it('S6/AC-52: only the candidate that started after the edit survives', () => {
    // Edited at 10:30: the run (10:00) measured the old case, the check (11:00) the new one.
    expect(pickLastResult(run, check, new Date('2026-12-15T10:30:00Z'))?.source).toBe('check');
  });

  it('S6/AC-52: a single candidate is returned as is; no candidates -> null', () => {
    expect(pickLastResult(run, null, CASE_OLD)?.source).toBe('run');
    expect(pickLastResult(null, null, CASE_OLD)).toBeNull();
  });
});

describe('checkOutcome / failedCheck (S6 section G)', () => {
  const mustFind = { id: 'c1', kind: 'must_find' as const, file: 'src/a.ts', start_line: 2, end_line: 2 };
  const hit = { file: 'src/a.ts', start_line: 2, end_line: 2 };

  it('S6/AC-51: counts the grounded findings and keeps duration and cost', () => {
    const o = checkOutcome(mustFind, { grounded: [hit], dropped: [] }, false, 1800, 0.02);
    // One grounded finding overlaps the expected range -> found and passed.
    expect(o).toMatchObject({ pass: true, found: true, gotFindings: 1, durationMs: 1800, costUsd: 0.02 });
  });

  it('S6/AC-51: no cost reported stays null (never 0)', () => {
    expect(checkOutcome(mustFind, { grounded: [], dropped: [] }, true, 5, null)).toMatchObject({
      pass: false, found: false, gotFindings: 0, costUsd: null, noRepoContext: true,
    });
  });

  it('S6/AC-54: a failed check is not passed, found nothing and carries only the reason', () => {
    expect(failedCheck('The model call failed', new Date('2026-12-15T10:00:00Z'), 12)).toMatchObject({
      source: 'check', run_id: null, pass: false, got_findings: 0, error: 'The model call failed', duration_ms: 12,
    });
  });
});

describe('skill host rules (SPEC-07)', () => {
  const host = (id: string, name: string, hasSkillEffective = false): HostCandidate => ({ id, name, version: 1, hasSkillEffective });

  it('S7/AC-19: hosts are listed by name A→Z, ties by id', () => {
    const list = hostOptions([host('3', 'beta'), host('2', 'Alpha'), host('1', 'Alpha')]);
    // Expected order: Alpha(1), Alpha(2), beta(3) — locale-aware, id breaks the tie.
    expect(list.map((h) => h.id)).toEqual(['1', '2', '3']);
  });

  it('S7/AC-19: default = first host (A→Z) with the skill effective', () => {
    expect(defaultHostId([host('a', 'Alpha'), host('b', 'Beta', true), host('c', 'Gamma', true)])).toBe('b');
  });

  it('S7/AC-19: no host has the skill effective → the first host in the list', () => {
    expect(defaultHostId([host('b', 'Beta'), host('a', 'Alpha')])).toBe('a');
  });

  it('S7/AC-19: a workspace without agents has no default host', () => {
    expect(defaultHostId([])).toBeNull();
  });

  it('S7/AC-8: config = the host prompt, model, provider, strategy and repo-intel with ONLY this skill', () => {
    const cfg = skillRunConfig(
      { systemPrompt: 'HOST PROMPT', provider: 'anthropic', model: 'm1', strategy: 'map-reduce', repoIntel: false },
      { id: 's1', name: 'skill', body: 'BODY' },
    );
    expect(cfg).toEqual({
      system_prompt: 'HOST PROMPT', provider: 'anthropic', model: 'm1', strategy: 'map-reduce', repo_intel: false,
      skills: [{ id: 's1', name: 'skill', body: 'BODY' }],
    });
  });

  it('S7/AC-20: a globally disabled skill is still part of the config', () => {
    const skill = { id: 's1', name: 'skill', body: 'BODY', enabled: false };
    const cfg = skillRunConfig(
      { systemPrompt: 'p', provider: 'openai', model: 'm', strategy: 'single-pass', repoIntel: true },
      skill,
    );
    expect(cfg.skills.map((x) => x.id)).toEqual(['s1']);
  });
});
