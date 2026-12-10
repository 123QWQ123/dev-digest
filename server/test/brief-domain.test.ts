import { describe, it, expect } from 'vitest';
import type { BlastRadiusReport } from '@devdigest/shared';
import { buildBriefPrompt, type BriefPromptInput, type BriefResult } from '@devdigest/reviewer-core';
import {
  addedLineRanges,
  fileFacts,
  fileSnapshot,
  groundingIndex,
  missingInputs,
  blastForPrompt,
} from '../src/modules/brief/domain/facts.js';
import { fitBudget } from '../src/modules/brief/domain/budget.js';
import { groundBrief, formatRef } from '../src/modules/brief/domain/ground.js';

const count = (s: string): number => s.length; // deterministic stand-in for cl100k
const size = (i: BriefPromptInput): number => buildBriefPrompt(i).reduce((n, m) => n + count(m.content), 0);

// ---------- AC-7 facts ----------
describe('AC-7: added-line ranges and per-file facts', () => {
  it('AC-7: only + lines count; context lines and deletions do not', () => {
    const patch = ['@@ -1,4 +10,6 @@', ' ctx a', ' ctx b', '+add 12', '+add 13', '-gone', ' ctx c', '+add 16'].join('\n');
    expect(addedLineRanges(patch)).toEqual([[12, 13], [15, 15]]);
  });
  it('AC-7: leading context lines do not shift the first range', () => {
    expect(addedLineRanges('@@ -5,3 +5,4 @@\n a\n b\n c\n+d')).toEqual([[8, 8]]);
  });
  it('AC-7: deletion-only hunk -> no ranges; second hunk restarts at its own start', () => {
    expect(addedLineRanges('@@ -3,2 +3,0 @@\n-x\n-y')).toEqual([]);
    expect(addedLineRanges('@@ -1,1 +1,2 @@\n a\n+b\n@@ -50,1 +51,2 @@\n c\n+d')).toEqual([[2, 2], [52, 52]]);
  });
  it('AC-7: patchless files stay in the stats with has_patch false and no ranges', () => {
    const facts = fileFacts([
      { path: 'src/a.ts', additions: 1, deletions: 0, patch: '@@ -1,1 +1,2 @@\n a\n+b' },
      { path: 'logo.png', additions: 0, deletions: 0, patch: null },
    ]);
    expect(facts).toHaveLength(2);
    expect(facts[0]).toMatchObject({ path: 'src/a.ts', role: 'core', ranges: [[2, 2]], has_patch: true });
    expect(facts[1]).toMatchObject({ path: 'logo.png', ranges: [], has_patch: false });
  });
});

describe('AC-46: file snapshot marker', () => {
  it('AC-46: rows < files_count -> incomplete with both numbers', () => {
    expect(fileSnapshot(100, 250)).toEqual({ complete: false, files_read: 100, files_total: 250 });
    expect(fileSnapshot(250, 250)).toEqual({ complete: true, files_read: 250, files_total: 250 });
  });
  it('AC-46: highest-churn file at position 150 of 300 is kept when files are trimmed', () => {
    const files = Array.from({ length: 300 }, (_, i) => ({
      path: `f${i}.ts`, role: 'core' as const, additions: i === 150 ? 900 : 1, deletions: 0, ranges: [], has_patch: true,
    }));
    const input: BriefPromptInput = { title: 't', files };
    const target = size({ ...input, files: files.slice(0, 5) });
    const r = fitBudget(input, count, target);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.trimmed).toEqual(['file_stats']);
      expect(r.input.files.map((f) => f.path)).toContain('f150.ts');
      expect(r.inputTokens).toBeLessThanOrEqual(target);
    }
  });
});

// ---------- AC-11 ----------
const report = (over: Partial<BlastRadiusReport> = {}): BlastRadiusReport => ({
  changed_symbols: [], downstream: [], summary: 's', degraded: false, reason: null, indexed_sha: 'x',
  stats: { symbols: 0, callers: 0, endpoints: 0, crons: 0, files: 0 },
  limits: { max_callers_per_symbol: 5, depth: 1 }, ...over,
});
const intent = { intent: 'i', in_scope: [], out_of_scope: [] };
describe('AC-11: missing inputs', () => {
  it('AC-11: no intent -> intent; lookup error -> blast; degraded without data -> blast', () => {
    expect(missingInputs(null, report())).toEqual(['intent']);
    expect(missingInputs(intent, 'error')).toEqual(['blast']);
    expect(missingInputs(null, report({ degraded: true, reason: 'no_data' }))).toEqual(['intent', 'blast']);
  });
  it('AC-11: partial index with data is NOT missing; healthy empty report is NOT missing', () => {
    const withData = report({
      degraded: true, reason: 'index_partial',
      changed_symbols: [{ name: 'f', file: 'a.ts', kind: 'function' }],
    });
    expect(missingInputs(intent, withData)).toEqual([]);
    expect(missingInputs(intent, report())).toEqual([]);
  });
});

// ---------- AC-9 / AC-43 ----------
describe('AC-9 / AC-43: token budget', () => {
  const callers = Array.from({ length: 40 }, (_, i) => ({ symbol: 's', name: `c${i}`, file: `c${i}.ts`, line: i + 1 }));
  const files = Array.from({ length: 30 }, (_, i) => ({
    path: `src/file${i}.ts`, role: 'core' as const, additions: i + 1, deletions: 0, ranges: [] as [number, number][], has_patch: true,
  }));
  const full: BriefPromptInput = {
    title: 'T',
    description: 'd'.repeat(600),
    issue: { ref: '#1', text: 'i'.repeat(600) },
    blast: { summary: 'sum', changed_symbols: [], callers },
    docs: [
      { path: 'docs/a.md', text: 'A'.repeat(500) },
      { path: 'docs/b.md', text: 'B'.repeat(500) },
    ],
    files,
  };
  const without = (over: Partial<BriefPromptInput>): BriefPromptInput => ({ ...full, ...over });

  it('AC-9: fits -> nothing trimmed', () => {
    const r = fitBudget(full, count, size(full));
    expect(r).toMatchObject({ ok: true, trimmed: [] });
  });
  it('AC-9: step 1 drops documents (last first) before anything else', () => {
    const target = size(without({ docs: [full.docs![0]!] }));
    const r = fitBudget(full, count, target);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.trimmed).toEqual(['documents']);
      expect(r.input.docs?.map((d) => d.path)).toEqual(['docs/a.md']);
      expect(r.input.blast?.callers).toHaveLength(40);
    }
  });
  it('AC-9: then callers, issue, description, file stats — and lists every trimmed kind', () => {
    const noDocs = { docs: [] };
    const noCallers = { ...noDocs, blast: { ...full.blast!, callers: [] } };
    const noIssue = { ...noCallers, issue: { ref: '#1', text: '' } };
    const noDesc = { ...noIssue, description: '' };
    let r = fitBudget(full, count, size(without(noCallers)));
    expect(r.ok && r.trimmed).toEqual(['documents', 'blast_callers']);
    r = fitBudget(full, count, size(without(noIssue)));
    expect(r.ok && r.trimmed).toEqual(['documents', 'blast_callers', 'issue']);
    r = fitBudget(full, count, size(without(noDesc)));
    expect(r.ok && r.trimmed).toEqual(['documents', 'blast_callers', 'issue', 'description']);
    r = fitBudget(full, count, size(without({ ...noDesc, files: files.slice(-3) })));
    expect(r.ok && r.trimmed).toEqual(['documents', 'blast_callers', 'issue', 'description', 'file_stats']);
    if (r.ok) expect(r.input.files.map((f) => f.path)).toEqual(files.slice(-3).map((f) => f.path)); // most churn kept
  });
  it('AC-43: still over after step 5 -> not ok, trimmed kinds reported', () => {
    const r = fitBudget(full, count, 50);
    expect(r.ok).toBe(false);
    expect(r.trimmed).toEqual(['documents', 'blast_callers', 'issue', 'description', 'file_stats']);
  });
  it('AC-44: an ok result never exceeds the max by the exact count', () => {
    for (const max of [3000, 2500, 2000, 1800, 1500]) {
      const r = fitBudget(full, count, max);
      if (r.ok) expect(size(r.input)).toBeLessThanOrEqual(max);
    }
  });
});

// ---------- grounding ----------
const files = fileFacts([
  { path: 'src/a.ts', additions: 3, deletions: 0, patch: '@@ -1,3 +10,5 @@\n x\n+one\n+two\n y\n+three' }, // added 11-12, 14
  { path: 'logo.png', additions: 0, deletions: 0, patch: null },
  { path: 'del.ts', additions: 0, deletions: 2, patch: '@@ -1,2 +1,0 @@\n-a\n-b' },
  { path: 'a:12', additions: 1, deletions: 0, patch: '@@ -1,1 +1,2 @@\n z\n+q' },
]);
const blast = report({
  changed_symbols: [{ name: 'f', file: 'src/a.ts', kind: 'function' }],
  downstream: [
    {
      symbol: 'f', file: 'src/a.ts', endpoints_affected: [], crons_affected: [], truncated: false,
      callers: [{ name: 'g', file: 'lib/caller.ts', line: 7 }, { name: 'h', file: 'lib/caller.ts', line: 30 }, { name: 'k', file: 'src/a.ts', line: 40 }],
    },
  ],
});
const index = groundingIndex(files, blast);
const base = (over: Partial<BriefResult>): BriefResult => ({ summary: 's', risks: [], review_focus: [], ...over });
const risk = (refs: BriefResult['risks'][number]['refs'], over: Partial<BriefResult['risks'][number]> = {}) => ({
  kind: 'security', title: 't', explanation: 'e', severity: 'high' as const, refs, ...over,
});
const ref = (file: string, s: number | null = null, e: number | null = null) => ({ file, start_line: s, end_line: e });

describe('AC-10: path grounding', () => {
  it('AC-10: ./ a/ b/ normalised; patchless and blast files kept; others dropped; empty risk dropped', () => {
    const out = groundBrief(
      base({
        risks: [
          risk([ref('./src/a.ts'), ref('a/logo.png'), ref('b/lib/caller.ts'), ref('nope.ts')]),
          risk([ref('invented.ts')]),
          risk([]),
        ],
        review_focus: [
          { file: 'a/src/a.ts', line: null, reason: 'r' },
          { file: 'ghost.ts', line: null, reason: 'r' },
          { file: 'logo.png', line: null, reason: 'r' },
        ],
      }),
      index,
    );
    expect(out.risks).toHaveLength(1);
    expect(out.risks[0]!.refs.map((r) => r.file)).toEqual(['src/a.ts', 'logo.png', 'lib/caller.ts']);
    expect(out.review_focus.map((f) => f.file)).toEqual(['src/a.ts', 'logo.png']);
  });
  it('AC-10: a changed file literally named a:12 and a ref a + line 12 do not collide (structured)', () => {
    const out = groundBrief(base({ risks: [risk([ref('a:12'), ref('src/a.ts', 12, 12)])] }), index);
    expect(out.risks[0]!.refs).toEqual([ref('a:12'), ref('src/a.ts', 12, 12)]);
    expect(out.risks[0]!.file_refs).toEqual(['a:12', 'src/a.ts:12']);
    expect(formatRef(ref('src/a.ts', 11, 14))).toBe('src/a.ts:11-14');
  });
});

describe('AC-40: focus line grounding', () => {
  const focus = (file: string, line: number | null) =>
    groundBrief(base({ review_focus: [{ file, line, reason: 'r' }] }), index).review_focus[0]!.line;
  it('AC-40: changed file — line kept inside a range or on a caller line, else first changed line, else none', () => {
    expect(focus('src/a.ts', 12)).toBe(12); // inside 11-12
    expect(focus('src/a.ts', 40)).toBe(40); // known caller line
    expect(focus('src/a.ts', 99)).toBe(11); // first changed line
    expect(focus('src/a.ts', null)).toBe(11);
    expect(focus('logo.png', 5)).toBeNull(); // binary, no range
    expect(focus('del.ts', 1)).toBeNull(); // deletion-only
  });
  it('AC-40: blast-only file — caller line kept, else first caller line', () => {
    expect(focus('lib/caller.ts', 30)).toBe(30);
    expect(focus('lib/caller.ts', 1)).toBe(7);
    expect(focus('lib/caller.ts', null)).toBe(7);
  });
});

describe('AC-41: risk ref lines', () => {
  const lines = (r: ReturnType<typeof ref>) =>
    groundBrief(base({ risks: [risk([r])] }), index).risks[0]!.refs[0]!;
  it('AC-41: range kept on overlap or when it contains a caller line, else path only', () => {
    expect(lines(ref('src/a.ts', 12, 20))).toEqual(ref('src/a.ts', 12, 20)); // overlaps 11-12
    expect(lines(ref('src/a.ts', 35, 45))).toEqual(ref('src/a.ts', 35, 45)); // contains caller 40
    expect(lines(ref('src/a.ts', 100, 120))).toEqual(ref('src/a.ts'));
    expect(lines(ref('lib/caller.ts', 5, 8))).toEqual(ref('lib/caller.ts', 5, 8)); // caller 7
    expect(lines(ref('lib/caller.ts', 10, 12))).toEqual(ref('lib/caller.ts'));
  });
});

describe('AC-21 / AC-22: sort and caps (server side)', () => {
  it('AC-21: high -> medium -> low then model order, at most 8', () => {
    const mk = (n: string, severity: 'high' | 'medium' | 'low') => risk([ref('src/a.ts')], { title: n, severity });
    const out = groundBrief(
      base({ risks: [mk('l1', 'low'), mk('m1', 'medium'), mk('h1', 'high'), mk('m2', 'medium'), mk('h2', 'high'),
        mk('l2', 'low'), mk('x1', 'low'), mk('x2', 'low'), mk('x3', 'low'), mk('x4', 'low')] }),
      index,
    );
    expect(out.risks.map((r) => r.title)).toEqual(['h1', 'h2', 'm1', 'm2', 'l1', 'l2', 'x1', 'x2']);
  });
  it('AC-22: focus keeps model order, at most 10', () => {
    const items = Array.from({ length: 14 }, (_, i) => ({ file: 'src/a.ts', line: null, reason: `r${i}` }));
    const out = groundBrief(base({ review_focus: items }), index);
    expect(out.review_focus.map((f) => f.reason)).toEqual(items.slice(0, 10).map((f) => f.reason));
  });
  it('blastForPrompt flattens callers with their symbol', () => {
    expect(blastForPrompt(blast).callers[0]).toEqual({ symbol: 'f', name: 'g', file: 'lib/caller.ts', line: 7 });
  });
});

describe('R1-3: text trim never leaves a lone surrogate', () => {
  it('R1-3: trimmed issue / description text does not end in an unpaired high surrogate', () => {
    const full: BriefPromptInput = {
      title: 'T',
      description: '😀'.repeat(300),
      issue: { ref: '#1', text: '😀'.repeat(300) },
      files: [{ path: 'a.ts', role: 'core', additions: 1, deletions: 0, ranges: [], has_patch: true }],
    };
    const lone = (t: string) => /[\ud800-\udbff]$/.test(t);
    let trimmedSeen = 0;
    for (let max = size(full); max >= 60; max -= 5) {
      const r = fitBudget(full, count, max);
      if (!r.ok) continue;
      if (r.trimmed.includes('issue') || r.trimmed.includes('description')) trimmedSeen++;
      expect(lone(r.input.issue?.text ?? '')).toBe(false);
      expect(lone(r.input.description ?? '')).toBe(false);
    }
    expect(trimmedSeen).toBeGreaterThan(0);
  });
});
