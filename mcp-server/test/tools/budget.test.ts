import { describe, expect, it } from 'vitest';
import { GetFindingsArgs, RunAgentOnPrArgs } from '../../src/domain/schemas.js';
import { getFindings } from '../../src/tools/get-findings.js';
import { runAgentOnPr } from '../../src/tools/run-agent-on-pr.js';
import { ids, makeDeps, makeFinding, makeReview, makeRun } from '../support.js';

const BUDGET = 36_000;
const long = (n: number): string => ('\u001b[31m' + 'x'.repeat(n * 3)).slice(0, n * 3);

function hugeReview(count: number, over = {}) {
  return makeReview({
    summary: long(5_000),
    findings: Array.from({ length: count }, (_, i) =>
      makeFinding({
        severity: 'CRITICAL',
        title: long(2_000),
        file: 'p/'.repeat(500) + i,
        rationale: long(10_000),
        suggestion: long(10_000),
      }),
    ),
    ...over,
  });
}

describe('output budget', () => {
  it('get_findings worst case (10 reviews × 200 huge findings, max limit) stays under the budget', async () => {
    const { deps, api } = makeDeps();
    api.runs = Array.from({ length: 12 }, (_, i) => makeRun({ run_id: `run-${i}`, ran_at: `2026-12-06T${10 + i}:00:00Z` }));
    api.reviews = api.runs.map((r, i) => hugeReview(200, { id: `rev-${i}`, run_id: r.run_id }));
    const out = await getFindings(deps, GetFindingsArgs.parse({ repo: 'acme/api', pr: 3, all_runs: true, limit: 50 }));
    expect(JSON.stringify(out).length).toBeLessThan(BUDGET);
    expect(out.reviews).toHaveLength(10);
    for (const r of out.reviews) {
      expect(r.total_findings).toBe(200);
      expect(r.truncated).toBe(true);
      expect(r.verdict).toBe('request_changes');
    }
  });

  it('run_agent_on_pr worst case stays under the budget and keeps the verdict', async () => {
    const { deps, api } = makeDeps();
    api.reviews = [hugeReview(200, { run_id: ids.run })];
    const out = await runAgentOnPr(deps, RunAgentOnPrArgs.parse({ repo: 'acme/api', pr: 3, agent: ids.agent, limit: 50 }));
    expect(JSON.stringify(out).length).toBeLessThan(BUDGET);
    expect(out).toMatchObject({ status: 'done', verdict: 'request_changes', total_findings: 200, truncated: true });
    expect(out.findings.length).toBeGreaterThan(0);
  });

  it('a typical default response is small', async () => {
    const { deps, api } = makeDeps();
    api.reviews = [makeReview({ findings: Array.from({ length: 8 }, () => makeFinding()) })];
    const out = await getFindings(deps, GetFindingsArgs.parse({ repo: 'acme/api', pr: 3 }));
    expect(JSON.stringify(out).length).toBeLessThan(6_000);
  });
});
