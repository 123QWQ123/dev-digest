import { describe, expect, it } from 'vitest';
import { GetFindingsArgs } from '../../src/domain/schemas.js';
import { getFindings } from '../../src/tools/get-findings.js';
import { makeDeps, makeFinding, makeReview } from '../support.js';

const BUDGET = 36_000;
const long = (n: number): string => ('\u001b[31m' + 'x'.repeat(n * 3)).slice(0, n * 3);

function hugeReview(count: number) {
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
  });
}

describe('output budget', () => {
  it.each([
    ['concise, max limit', { limit: 50, detail: 'concise' }],
    ['full, max limit (capped to 20)', { limit: 50, detail: 'full' }],
  ])('worst case %s stays under %i chars', async (_n, over) => {
    const { deps, api } = makeDeps();
    api.reviews = [hugeReview(200)];
    const out = await getFindings(deps, GetFindingsArgs.parse({ repo: 'acme/api', pr: 3, ...over }));
    const size = JSON.stringify(out).length;
    expect(size).toBeLessThan(BUDGET);
    expect(out.total_matching).toBe(200);
    expect(out.truncated).toBe(true);
  });

  it('a typical default response is small', async () => {
    const { deps, api } = makeDeps();
    api.reviews = [makeReview({ findings: Array.from({ length: 8 }, () => makeFinding()) })];
    const out = await getFindings(deps, GetFindingsArgs.parse({ repo: 'acme/api', pr: 3 }));
    expect(JSON.stringify(out).length).toBeLessThan(4_000);
  });
});
