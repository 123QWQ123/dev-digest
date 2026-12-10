import { describe, it, expect } from 'vitest';
import { PrBrief, PrBriefRecord } from '@devdigest/shared';

const risk = {
  kind: 'security',
  title: 'Token check removed',
  explanation: 'The guard no longer runs.',
  severity: 'high' as const,
  file_refs: ['src/a.ts:3-5'],
  refs: [{ file: 'src/a.ts', start_line: 3, end_line: 5 }],
};

const brief = {
  intent: null,
  blast: null,
  risks: { risks: [risk] },
  history: { history: [] },
  summary: 'Short summary.',
  review_focus: [{ file: 'src/a.ts', line: null, reason: 'Start here' }],
};

describe('PrBrief contract', () => {
  it('AC-4: summary, review_focus and nullable intent/blast parse', () => {
    const parsed = PrBrief.parse(brief);
    expect(parsed.summary).toBe('Short summary.');
    expect(parsed.review_focus).toEqual([{ file: 'src/a.ts', line: null, reason: 'Start here' }]);
    expect(parsed.intent).toBeNull();
    expect(parsed.blast).toBeNull();
  });

  it('AC-4: a risk carries structured refs; a missing summary is rejected', () => {
    expect(PrBrief.parse(brief).risks.risks[0]?.refs).toEqual([
      { file: 'src/a.ts', start_line: 3, end_line: 5 },
    ]);
    const { summary: _s, ...noSummary } = brief;
    expect(PrBrief.safeParse(noSummary).success).toBe(false);
  });

  it('AC-4: record adds metadata, cost_usd nullable', () => {
    const record = {
      ...brief,
      pr_id: 'p1',
      head_sha: 'abc',
      generated_at: '2026-12-10T10:00:00Z',
      missing_inputs: ['intent', 'blast'],
      intent_stale: false,
      trimmed_inputs: ['documents'],
      file_snapshot: { complete: true, files_read: 2, files_total: 2 },
      provider: 'openai',
      model: 'gpt-4.1',
      tokens_in: 10,
      tokens_out: 5,
      cost_usd: null,
    };
    expect(PrBriefRecord.safeParse(record).success).toBe(true);
    expect(PrBriefRecord.safeParse({ ...record, missing_inputs: ['history'] }).success).toBe(false);
  });
});
