import { describe, it, expect } from 'vitest';
import type { LLMProvider, StructuredResult } from '@devdigest/shared';
import { MockLLMProvider, MockGitClient } from '../../server/src/adapters/mocks.js';
import { reviewPullRequest, reduceReviews } from '../src/index.js';
import { scoreFromFindings } from '../src/review/reduce.js';

/**
 * Engine-level test for reviewPullRequest (the core lifted out of the server's
 * runOneAgent). Uses the server's mock LLM + git so we exercise the real
 * assemble → completeStructured → reduce → grounding pipeline with no DB/SSE.
 */
describe('reviewPullRequest (engine)', () => {
  // One grounded finding (line 11 is in the MockGitClient diff) + one
  // hallucinated finding (line 999) the grounding gate must drop.
  const fixture = {
    verdict: 'request_changes',
    summary: 'secret key committed',
    score: 38,
    findings: [
      {
        id: 'f1',
        severity: 'CRITICAL',
        category: 'security',
        title: 'Hardcoded Stripe secret key',
        file: 'src/config.ts',
        start_line: 11,
        end_line: 11,
        rationale: 'sk_live in diff',
        confidence: 0.98,
        kind: 'finding',
      },
      {
        id: 'f-hallucinated',
        severity: 'WARNING',
        category: 'bug',
        title: 'phantom finding on a line not in the diff',
        file: 'src/config.ts',
        start_line: 999,
        end_line: 999,
        rationale: 'not real',
        confidence: 0.3,
        kind: 'finding',
      },
    ],
  };

  it('single-pass: assembles, grounds, drops the hallucinated finding', async () => {
    const llm = new MockLLMProvider('openai', { structured: fixture });
    const diff = await new MockGitClient().diff();

    const events: string[] = [];
    const outcome = await reviewPullRequest({
      systemPrompt: 'security reviewer',
      model: 'gpt-4.1',
      diff,
      llm,
      task: 'Review PR #482',
      onEvent: (e) => events.push(e.msg),
    });

    expect(outcome.mode).toBe('single-pass');
    expect(outcome.grounding).toBe('1/2 passed');
    expect(outcome.review.findings).toHaveLength(1);
    expect(outcome.review.findings[0]!.start_line).toBe(11);
    expect(outcome.dropped).toHaveLength(1);
    // Score is derived from the SURVIVING findings, not the model's self-reported
    // 38: one CRITICAL remains after grounding ⇒ 100 − 35 = 65.
    expect(outcome.review.score).toBe(65);
    // progress is surfaced (server bridges this onto SSE; runner logs it)
    expect(events.some((m) => m.includes('Citation grounding'))).toBe(true);
  });

  it('score is deterministic from findings: a clean approve scores 100', async () => {
    // Model "approves" but reports a nonsense low score (the cheap-model bug).
    // The engine must ignore that and score the zero findings as a perfect 100.
    const clean = { verdict: 'approve', summary: 'looks good', score: 10, findings: [] };
    const llm = new MockLLMProvider('openai', { structured: clean });
    const diff = await new MockGitClient().diff();

    const outcome = await reviewPullRequest({
      systemPrompt: 'security reviewer',
      model: 'deepseek/deepseek-v4-flash',
      diff,
      llm,
      task: 'Review PR #5',
    });

    expect(outcome.review.findings).toHaveLength(0);
    expect(outcome.review.score).toBe(100);
  });

  it('checkCancelled throwing aborts before the LLM call', async () => {
    const llm = new MockLLMProvider('openai', { structured: fixture });
    const diff = await new MockGitClient().diff();
    await expect(
      reviewPullRequest({
        systemPrompt: 's',
        model: 'gpt-4.1',
        diff,
        llm,
        checkCancelled: () => {
          throw new Error('cancelled');
        },
      }),
    ).rejects.toThrow('cancelled');
  });

  it('forwards sessionId to every LLM call (OpenRouter session grouping)', async () => {
    const seen: (string | undefined)[] = [];
    const recorder: LLMProvider = {
      id: 'openrouter',
      async completeStructured<T>(req): Promise<StructuredResult<T>> {
        seen.push(req.sessionId);
        return {
          data: fixture as unknown as T,
          model: req.model,
          tokensIn: 0,
          tokensOut: 0,
          costUsd: 0,
          raw: '',
          attempts: 1,
        };
      },
      async listModels() {
        return [];
      },
      async complete() {
        throw new Error('not used');
      },
      async embed() {
        return [];
      },
    };
    const diff = await new MockGitClient().diff();
    await reviewPullRequest({ systemPrompt: 's', model: 'm', diff, llm: recorder, sessionId: 'sess-abc' });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((s) => s === 'sess-abc')).toBe(true);
  });
});

describe('reviewPullRequest — intent + scope filter', () => {
  const mk = (id: string, p: Record<string, unknown>) => ({
    id,
    severity: 'WARNING',
    category: 'style',
    title: `T-${id}`,
    file: 'src/config.ts',
    start_line: 11,
    end_line: 11,
    rationale: 'r',
    confidence: 0.6,
    kind: 'finding',
    ...p,
  });
  const fixture = {
    verdict: 'comment',
    summary: 's',
    score: 50,
    findings: [
      mk('in', { scope: 'in', severity: 'SUGGESTION' }),
      mk('out-w', { scope: 'out', severity: 'WARNING' }),
      mk('out-c', { scope: 'out', severity: 'CRITICAL', category: 'perf' }),
    ],
  };
  const intent = (confidence: 'high' | 'medium' | 'low') => ({
    summary: 'sum',
    in_scope: ['a'],
    out_of_scope: ['b'],
    confidence,
  });
  const run = async (i?: ReturnType<typeof intent>) =>
    reviewPullRequest({
      systemPrompt: 's',
      model: 'm',
      diff: await new MockGitClient().diff(),
      llm: new MockLLMProvider('openai', { structured: fixture }),
      ...(i ? { intent: i } : {}),
    });

  it('drops out WARNING, keeps out CRITICAL, recomputes score, reports reason', async () => {
    const o = await run(intent('high'));
    expect(o.review.findings.map((x) => x.id)).toEqual(['in', 'out-c']);
    expect(o.outOfScopeDropped).toBe(1);
    expect(o.dropped.map((d) => d.reason)).toEqual(['out_of_scope']);
    expect(o.review.score).toBe(scoreFromFindings(o.review.findings));
    expect(o.assembly.intent).toContain('PR intent');
  });

  it('low confidence → nothing dropped, labels kept', async () => {
    const o = await run(intent('low'));
    expect(o.review.findings).toHaveLength(3);
    expect(o.outOfScopeDropped).toBe(0);
    expect(o.review.findings.find((x) => x.id === 'out-w')?.scope).toBe('out');
  });

  it('no intent → nothing dropped, all scopes null', async () => {
    const o = await run();
    expect(o.review.findings).toHaveLength(3);
    expect(o.review.findings.every((x) => x.scope === null)).toBe(true);
    expect(o.assembly.intent ?? null).toBeNull();
  });

  it('reduceReviews keeps scope across map-reduce partials', () => {
    const base = { id: 'x', severity: 'WARNING', category: 'style', title: 't', file: 'a', start_line: 1, end_line: 1, rationale: 'r', confidence: 0.5 };
    const part = (scope: 'in' | 'out') => ({ verdict: 'comment' as const, summary: 's', score: 80, findings: [{ ...base, scope }] });
    const merged = reduceReviews([part('in'), part('out')]);
    expect(merged.findings.map((x) => x.scope)).toEqual(['in', 'out']);
  });
});
