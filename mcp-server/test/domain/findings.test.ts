import { describe, expect, it } from 'vitest';
import { countBySeverity, effectiveLimit, findingState, toRunOutput } from '../../src/domain/findings.js';
import { RunOutput } from '../../src/domain/schemas.js';
import { makeFinding, makeReview, makeRun } from '../support.js';

const base = { repo: 'acme/api', pr: 3, minSeverity: 'SUGGESTION' as const, limit: 20, detail: 'concise' as const };

describe('toRunOutput', () => {
  const findings = [
    makeFinding({ severity: 'SUGGESTION', file: 'b.ts', start_line: 1 }),
    makeFinding({ severity: 'CRITICAL', file: 'z.ts', start_line: 5 }),
    makeFinding({ severity: 'WARNING', file: 'a.ts', start_line: 9 }),
    makeFinding({ severity: 'CRITICAL', file: 'a.ts', start_line: 2 }),
  ];
  const review = makeReview({ findings });

  it('sorts CRITICAL > WARNING > SUGGESTION, then file and line', () => {
    const out = toRunOutput(makeRun(), review, base);
    expect(out.findings.map((f) => `${f.severity}:${f.file}`)).toEqual([
      'CRITICAL:a.ts',
      'CRITICAL:z.ts',
      'WARNING:a.ts',
      'SUGGESTION:b.ts',
    ]);
    expect(out.status).toBe('done');
    expect(out.verdict).toBe('request_changes');
  });

  it('min_severity filters findings but counts cover everything', () => {
    const out = toRunOutput(makeRun(), review, { ...base, minSeverity: 'CRITICAL' });
    expect(out.findings).toHaveLength(2);
    expect(out.counts).toEqual({ critical: 2, warning: 1, suggestion: 1 });
    expect(out.total_matching).toBe(2);
    expect(out.truncated).toBe(false);
  });

  it('limit truncates and says so', () => {
    const out = toRunOutput(makeRun(), review, { ...base, limit: 1 });
    expect(out.returned).toBe(1);
    expect(out.total_matching).toBe(4);
    expect(out.truncated).toBe(true);
    expect(out.next_step).toBeDefined();
  });

  it('concise has no rationale; full adds rationale, suggestion, confidence and caps at 20', () => {
    expect(toRunOutput(makeRun(), review, base).findings[0]).not.toHaveProperty('rationale');
    const full = toRunOutput(makeRun(), review, { ...base, detail: 'full' }).findings[0];
    expect(full).toMatchObject({ rationale: 'Because.', suggestion: 'Fix it.', confidence: 0.8 });
    expect(effectiveLimit(50, 'full')).toBe(20);
    expect(effectiveLimit(50, 'concise')).toBe(50);
  });

  it('running run without review: status running, empty findings, next step', () => {
    const out = toRunOutput(makeRun({ status: 'running' }), null, base);
    expect(out).toMatchObject({ status: 'running', findings: [], verdict: null, total_matching: 0 });
    expect(out.next_step).toContain('get_findings');
  });

  it('cleans untrusted text and never leaks code or prompts', () => {
    const evil = makeFinding({ title: '\u001b[31mHACK\u001b[0m'.padEnd(500, 'x'), rationale: 'r'.repeat(900) });
    const out = toRunOutput(makeRun(), makeReview({ findings: [evil], summary: 's'.repeat(900) }), {
      ...base,
      detail: 'full',
    });
    expect(out.findings[0]?.title.startsWith('HACK')).toBe(true);
    expect(out.findings[0]?.title.length).toBeLessThanOrEqual(200);
    expect(out.findings[0]?.rationale?.length).toBeLessThanOrEqual(500);
    expect(out.summary?.length).toBeLessThanOrEqual(500);
  });

  it('validates against the output schema', () => {
    expect(RunOutput.safeParse(toRunOutput(makeRun(), review, base)).success).toBe(true);
  });

  it('state and counts helpers', () => {
    expect(findingState({ accepted_at: null, dismissed_at: null })).toBe('open');
    expect(findingState({ accepted_at: 'x', dismissed_at: null })).toBe('accepted');
    expect(findingState({ accepted_at: 'x', dismissed_at: 'y' })).toBe('dismissed');
    expect(countBySeverity(findings)).toEqual({ critical: 2, warning: 1, suggestion: 1 });
  });
});
