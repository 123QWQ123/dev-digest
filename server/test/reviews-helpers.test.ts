import { describe, it, expect } from 'vitest';
import { findingRowToDto, reviewToDto, taskLine } from '../src/modules/reviews/helpers.js';

/**
 * Unit coverage for the review task-line. The key invariant: our trusted
 * instruction always tells the model to review the whole diff and never
 * withhold a security/correctness finding — no matter what the PR text claims.
 */

describe('taskLine', () => {
  const pull = { number: 3, title: 'test: vulnerable fixture', author: 'burnjohn' } as never;

  it('names the PR being reviewed', () => {
    const line = taskLine(pull);
    expect(line).toContain('#3');
    expect(line).toContain('test: vulnerable fixture');
  });

  it('keeps the non-negotiable "never withhold security" rule', () => {
    const line = taskLine(pull);
    expect(line).toMatch(/never .*withhold .*(or downgrade )?.*security/i);
    expect(line).toMatch(/review the entire diff/i);
  });
});

describe('scope + out_of_scope_dropped mapping', () => {
  const row = {
    id: 'f', reviewId: 'r', file: 'a.ts', startLine: 1, endLine: 1, severity: 'WARNING',
    category: 'bug', title: 't', rationale: 'r', suggestion: null, confidence: 0.5, kind: 'finding',
    scope: 'out', trifectaComponents: null, acceptedAt: null, dismissedAt: null,
  } as never;

  it('maps stored scope and nulls an unknown legacy value', () => {
    expect(findingRowToDto(row).scope).toBe('out');
    expect(findingRowToDto({ ...(row as object), scope: 'weird' } as never).scope).toBeNull();
    expect(findingRowToDto({ ...(row as object), scope: null } as never).scope).toBeNull();
  });

  it('exposes out_of_scope_dropped on the review DTO', () => {
    const review = {
      id: 'r', prId: 'p', agentId: null, runId: null, kind: 'review', verdict: null, summary: null,
      score: null, model: null, outOfScopeDropped: 2, createdAt: new Date(0),
    } as never;
    expect(reviewToDto(review, []).out_of_scope_dropped).toBe(2);
  });
});
