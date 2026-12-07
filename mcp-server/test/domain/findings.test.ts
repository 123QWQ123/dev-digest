import { describe, expect, it } from 'vitest';
import { countBySeverity, findingState, reviewOfRun, toReviewOutput } from '../../src/domain/findings.js';
import { ReviewOutput } from '../../src/domain/schemas.js';
import { ids, makeFinding, makeReview, makeRun } from '../support.js';

const base = { minSeverity: 'SUGGESTION' as const, limit: 20 };

describe('toReviewOutput', () => {
  const findings = [
    makeFinding({ severity: 'SUGGESTION', file: 'b.ts', start_line: 1 }),
    makeFinding({ severity: 'CRITICAL', file: 'z.ts', start_line: 5 }),
    makeFinding({ severity: 'WARNING', file: 'a.ts', start_line: 9 }),
    makeFinding({ severity: 'CRITICAL', file: 'a.ts', start_line: 2 }),
  ];
  const review = makeReview({ findings });

  it('is one object with verdict, summary, score, review identity and findings', () => {
    const out = toReviewOutput(makeRun(), review, base);
    expect(out).toMatchObject({
      review_id: ids.review,
      run_id: ids.run,
      agent_id: ids.agent,
      agent_name: 'Security Reviewer',
      status: 'done',
      verdict: 'request_changes',
      summary: 'Needs work.',
      score: 72,
      model: 'm',
      created_at: '2026-12-06T10:00:00.000Z',
      total_findings: 4,
    });
  });

  it('sorts CRITICAL > WARNING > SUGGESTION, then file and line', () => {
    const out = toReviewOutput(makeRun(), review, base);
    expect(out.findings.map((f) => `${f.severity}:${f.file}`)).toEqual([
      'CRITICAL:a.ts',
      'CRITICAL:z.ts',
      'WARNING:a.ts',
      'SUGGESTION:b.ts',
    ]);
  });

  it('min_severity filters findings but total_findings and counts cover everything', () => {
    const out = toReviewOutput(makeRun(), review, { ...base, minSeverity: 'CRITICAL' });
    expect(out.findings).toHaveLength(2);
    expect(out.total_findings).toBe(4);
    expect(out.counts).toEqual({ critical: 2, warning: 1, suggestion: 1 });
    expect(out.truncated).toBe(false);
  });

  it('limit truncates and says so', () => {
    const out = toReviewOutput(makeRun(), review, { ...base, limit: 1 });
    expect(out.findings).toHaveLength(1);
    expect(out.truncated).toBe(true);
  });

  it('each finding carries rationale and suggestion, never confidence or code', () => {
    const f = toReviewOutput(makeRun(), review, base).findings[0];
    expect(f).toMatchObject({ rationale: 'Because.', suggestion: 'Fix it.', state: 'open' });
    expect(f).not.toHaveProperty('confidence');
    expect(f).not.toHaveProperty('evidence');
  });

  it('running run without review: status running, empty findings, no verdict', () => {
    const out = toReviewOutput(makeRun({ status: 'running' }), null, base);
    expect(out).toMatchObject({ status: 'running', findings: [], verdict: null, review_id: null, total_findings: 0 });
  });

  it('cleans untrusted text', () => {
    const evil = makeFinding({ title: '\u001b[31mHACK\u001b[0m'.padEnd(500, 'x'), rationale: 'r'.repeat(900) });
    const out = toReviewOutput(makeRun(), makeReview({ findings: [evil], summary: 's'.repeat(900) }), base);
    expect(out.findings[0]?.title.startsWith('HACK')).toBe(true);
    expect(out.findings[0]?.title.length).toBeLessThanOrEqual(200);
    expect(out.findings[0]?.rationale.length).toBeLessThanOrEqual(500);
    expect(out.summary?.length).toBeLessThanOrEqual(500);
  });

  it('validates against the output schema', () => {
    expect(ReviewOutput.safeParse(toReviewOutput(makeRun(), review, base)).success).toBe(true);
  });

  it('reviewOfRun, state and counts helpers', () => {
    expect(reviewOfRun([review], ids.run)?.id).toBe(ids.review);
    expect(reviewOfRun([review], 'other')).toBeNull();
    expect(findingState({ accepted_at: null, dismissed_at: null })).toBe('open');
    expect(findingState({ accepted_at: 'x', dismissed_at: null })).toBe('accepted');
    expect(findingState({ accepted_at: 'x', dismissed_at: 'y' })).toBe('dismissed');
    expect(countBySeverity(findings)).toEqual({ critical: 2, warning: 1, suggestion: 1 });
  });
});
