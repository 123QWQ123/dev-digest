import { describe, it, expect } from 'vitest';
import {
  Review,
  Finding,
  Intent,
  BlastRadius,
  BlastRadiusReport,
  PrHistoryReport,
  Risks,
  PrHistory,
  SmartDiff,
  Conformance,
  Onboarding,
  EvalRun,
  EvalRunStart,
  EvalCaseCreate,
  MemoryItem,
  RunTrace,
  Settings,
  SettingsUpdate,
  StatsPeriodQuery,
  SaveContextFileInput,
  PromptAssembly,
  SpecFile,
  ContextAttachmentSet,
  SetContextAttachmentsInput,
  Repo,
  PrDetail,
} from '@devdigest/shared';

/**
 * Contract tests — parse/round-trip the fixtures from data.jsx/data2.jsx
 * so feature agents can rely on the schemas matching the prototype data.
 */
describe('AI contracts parse fixtures', () => {
  it('Review + Finding (data.jsx VERDICT/FINDINGS)', () => {
    const review = Review.parse({
      verdict: 'request_changes',
      summary: 'Two blockers before merge.',
      score: 61,
      findings: [
        {
          id: 'f1',
          severity: 'CRITICAL',
          category: 'security',
          title: 'Hardcoded Stripe secret key in commit',
          file: 'src/config.ts',
          start_line: 12,
          end_line: 12,
          rationale: 'Line 12 contains a literal `sk_live_` Stripe key.',
          suggestion: 'Move to env and rotate.',
          confidence: 0.98,
          kind: 'secret_leak',
        },
      ],
    });
    expect(review.findings).toHaveLength(1);
    expect(review.score).toBe(61);
    // scope is tolerant: missing / invalid parse to null instead of rejecting the finding
    expect(review.findings[0]?.scope).toBeNull();
  });

  it('Finding.scope keeps in/out and nulls anything else', () => {
    const base = {
      id: 'f', severity: 'WARNING', category: 'bug', title: 't', file: 'a.ts',
      start_line: 1, end_line: 1, rationale: 'r', confidence: 0.5,
    };
    expect(Finding.parse({ ...base, scope: 'out' }).scope).toBe('out');
    expect(Finding.parse({ ...base, scope: 'in' }).scope).toBe('in');
    expect(Finding.parse({ ...base, scope: 'maybe' }).scope).toBeNull();
  });

  it('lethal-trifecta Finding variant', () => {
    const f = Finding.parse({
      id: 'f2',
      severity: 'CRITICAL',
      category: 'security',
      title: 'Lethal trifecta',
      file: 'src/api/public/webhooks.ts',
      start_line: 61,
      end_line: 74,
      rationale: 'all three legs present',
      confidence: 0.79,
      kind: 'lethal_trifecta',
      trifecta_components: ['private_data_access', 'untrusted_input', 'exfil_path'],
      evidence: [{ component: 'untrusted_input', file: 'src/api/public/webhooks.ts', line: 61 }],
    });
    expect(f.trifecta_components).toContain('exfil_path');
  });

  it('Intent / BlastRadius / Risks / PrHistory', () => {
    expect(() =>
      Intent.parse({ intent: 'x', in_scope: ['a'], out_of_scope: ['b'] }),
    ).not.toThrow();
    expect(() =>
      BlastRadius.parse({
        changed_symbols: [{ name: 'rateLimit', file: 'a.ts', kind: 'function' }],
        downstream: [
          {
            symbol: 'rateLimit',
            callers: [{ name: 'publicRouter', file: 'b.ts', line: 23 }],
            endpoints_affected: ['GET /x'],
            crons_affected: ['c'],
          },
        ],
        summary: 's',
      }),
    ).not.toThrow();
    expect(() =>
      Risks.parse({
        risks: [{ kind: 'security', title: 't', explanation: 'e', severity: 'high', file_refs: [] }],
      }),
    ).not.toThrow();
    expect(() =>
      PrHistory.parse({
        history: [
          {
            pr_number: 401,
            title: 't',
            merged_at: '2026-03-18',
            author: 'a',
            files_overlap: [],
            notes: 'n',
          },
        ],
      }),
    ).not.toThrow();
  });

  it('BlastRadiusReport extends BlastRadius and validates reason', () => {
    const report = {
      changed_symbols: [{ name: 'getContext', file: 'a.ts', kind: 'function' }],
      downstream: [
        {
          symbol: 'getContext',
          file: 'a.ts',
          callers: [{ name: 'agentsRoutes', file: 'b.ts', line: 23 }],
          endpoints_affected: ['GET /agents'],
          crons_affected: [],
          truncated: false,
        },
      ],
      summary: 's',
      degraded: true,
      reason: 'index_partial',
      indexed_sha: 'abc',
      stats: { symbols: 1, callers: 1, endpoints: 1, crons: 0, files: 1 },
      limits: { max_callers_per_symbol: 20, depth: 1 },
    };
    expect(() => BlastRadiusReport.parse(report)).not.toThrow();
    expect(() => BlastRadius.parse(report)).not.toThrow();
    expect(BlastRadiusReport.safeParse({ ...report, reason: 'nope' }).success).toBe(false);
    expect(BlastRadiusReport.safeParse({ ...report, reason: null, indexed_sha: null }).success).toBe(true);
    expect(
      BlastRadiusReport.safeParse({ ...report, limits: { max_callers_per_symbol: 20, depth: 2 } }).success,
    ).toBe(false);
  });

  it('PrHistoryReport', () => {
    expect(() =>
      PrHistoryReport.parse({
        history: [],
        status: 'unavailable',
        reason: 'no_token',
        files_considered: 0,
        files_total: 3,
      }),
    ).not.toThrow();
  });

  it('SmartDiff (data.jsx DIFF)', () => {
    const d = SmartDiff.parse({
      groups: [
        {
          role: 'core',
          files: [{ path: 'a.ts', additions: 84, deletions: 0, finding_lines: [28, 52] }],
        },
      ],
      split_suggestion: { too_big: false, total_lines: 285, proposed_splits: [] },
    });
    expect(d.groups[0]!.role).toBe('core');
  });

  it('SmartDiff accepts tests/docs roles and rejects an unknown role', () => {
    const split = { too_big: false, total_lines: 0, proposed_splits: [] };
    const d = SmartDiff.parse({
      groups: [
        { role: 'tests', files: [] },
        { role: 'docs', files: [] },
      ],
      split_suggestion: split,
    });
    expect(d.groups.map((g) => g.role)).toEqual(['tests', 'docs']);
    expect(() =>
      SmartDiff.parse({ groups: [{ role: 'misc', files: [] }], split_suggestion: split }),
    ).toThrow();
  });

  it('Conformance / Onboarding / EvalRun / MemoryItem', () => {
    expect(() =>
      Conformance.parse({
        spec_id: 's1',
        spec_title: 'Spec',
        items: [{ requirement: 'r', status: 'implemented' }],
        completeness_pct: 80,
      }),
    ).not.toThrow();
    expect(() =>
      Onboarding.parse({
        sections: [{ kind: 'architecture', title: 'T', body: 'b', links: [] }],
      }),
    ).not.toThrow();
    expect(() =>
      EvalRun.parse({
        recall: 0.82,
        precision: 0.91,
        citation_accuracy: 0.95,
        traces_passed: 17,
        traces_total: 20,
        duration_ms: 12000,
        cost_usd: 0.23,
        per_trace: [{ name: 't01', pass: true, expected: 'x', actual: 'x' }],
      }),
    ).not.toThrow();
    expect(() =>
      MemoryItem.parse({
        content: 'c',
        scope: 'team',
        kind: 'decision',
        confidence: 0.92,
        sources: [{ pr: 401, context: 'ctx' }],
      }),
    ).not.toThrow();
  });

  it('RunTrace (data2.jsx TRACE single-document)', () => {
    const trace = RunTrace.parse({
      config: { agent: 'Security Reviewer', version: 'v7', model: 'gpt-4.1', pr: 482, source: 'local' },
      stats: { duration_ms: 8200, tokens_in: 14820, tokens_out: 1240, findings: 3, grounding: '3/3 passed' },
      prompt_assembly: { system: 's', user: 'u' },
      tool_calls: [{ tool: 'read_file', args: "'src/config.ts'", meta: '1,240 bytes', ms: 120 }],
      raw_output: '{}',
      memory_pulled: [{ pr: 288, text: 'verified via stripe-signature' }],
      specs_read: ['specs/security-baseline.md'],
      log: [{ t: '00.00', kind: 'info', msg: 'started' }],
    });
    expect(trace.tool_calls).toHaveLength(1);
  });
});

describe('platform DTOs', () => {
  it('Settings defaults + passthrough', () => {
    const s = Settings.parse({ extra_key: 'x' });
    expect(s.theme).toBe('dark');
    expect((s as Record<string, unknown>).extra_key).toBe('x');
  });

  it('Repo + PrDetail', () => {
    expect(() =>
      Repo.parse({
        id: 'r1',
        workspace_id: 'w1',
        owner: 'acme',
        name: 'payments-api',
        full_name: 'acme/payments-api',
        default_branch: 'main',
        clone_path: null,
        last_polled_at: null,
        created_by: null,
      }),
    ).not.toThrow();
    expect(() =>
      PrDetail.parse({
        number: 482,
        title: 't',
        author: 'a',
        branch: 'b',
        base: 'main',
        head_sha: 'sha',
        additions: 1,
        deletions: 0,
        files_count: 1,
        status: 'open',
        files: [],
        commits: [],
      }),
    ).not.toThrow();
  });
});

describe('project context contracts', () => {
  it('AC-16 (rev 6): Settings has no project_context_budget default any more', () => {
    expect(Settings.parse({})).not.toHaveProperty('project_context_budget');
  });

  it('AC-17: a trace stored before rev 6 with an over_budget entry still parses', () => {
    const entry = { path: 'specs/a.md', source: { kind: 'agent', name: 'R' }, tokens: 10, status: 'over_budget' };
    expect(PromptAssembly.safeParse({ system: 's', user: 'u', project_context: [entry] }).success).toBe(true);
  });

  it('SPEC-05 AC-25: SaveContextFileInput needs a path and caps the text at 2 MiB', () => {
    expect(SaveContextFileInput.safeParse({ path: 'specs/a.md', content: '' }).success).toBe(true);
    expect(SaveContextFileInput.safeParse({ path: '', content: 'x' }).success).toBe(false);
    expect(SaveContextFileInput.safeParse({ path: 'specs/a.md', content: 'x'.repeat(2 * 1024 * 1024 + 1) }).success).toBe(false);
  });

  it('AC-17: PromptAssembly without project_context (old trace) still parses', () => {
    const pa = PromptAssembly.parse({ system: 's', user: 'u' });
    expect(pa.project_context).toBeUndefined();
  });

  it('AC-17: PromptAssembly parses project_context entries and rejects an unknown status', () => {
    const entry = { path: 'specs/a.md', source: { kind: 'agent', name: 'Reviewer' }, tokens: 10, status: 'included' };
    expect(PromptAssembly.parse({ system: 's', user: 'u', project_context: [entry] }).project_context).toHaveLength(1);
    expect(
      PromptAssembly.safeParse({ system: 's', user: 'u', project_context: [{ ...entry, status: 'dropped' }] }).success,
    ).toBe(false);
  });

  it('AC-1: SpecFile requires tokens and a type of specs|docs|insights', () => {
    expect(SpecFile.safeParse({ path: 'specs/a.md', tokens: 3, type: 'specs' }).success).toBe(true);
    expect(SpecFile.safeParse({ path: 'a.md', tokens: 3, type: 'other' }).success).toBe(false);
    expect(SpecFile.safeParse({ path: 'a.md', type: 'docs' }).success).toBe(false);
  });

  it('AC-11: ContextAttachmentSet accepts a missing item with null type', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(
      ContextAttachmentSet.safeParse({
        repo_id: id,
        owner: { kind: 'skill', id, name: 'S' },
        items: [{ path: 'docs/gone.md', tokens: 0, missing: true, type: null }],
        total_tokens: 0,
        effective: [],
      }).success,
    ).toBe(true);
  });

  it('AC-6: SetContextAttachmentsInput rejects empty path and more than 1000 paths', () => {
    expect(SetContextAttachmentsInput.safeParse({ paths: [''] }).success).toBe(false);
    expect(SetContextAttachmentsInput.safeParse({ paths: Array(1001).fill('a.md') }).success).toBe(false);
    expect(SetContextAttachmentsInput.safeParse({ paths: ['a.md'] }).success).toBe(true);
  });
});

describe('eval contracts (SPEC-06)', () => {
  it('AC-10: trials default to 1', () => {
    expect(EvalRunStart.parse({}).trials).toBe(1);
  });
  it('AC-11: trials outside 1..5 are rejected', () => {
    expect(EvalRunStart.safeParse({ trials: 0 }).success).toBe(false);
    expect(EvalRunStart.safeParse({ trials: 6 }).success).toBe(false);
    expect(EvalRunStart.safeParse({ trials: 5 }).success).toBe(true);
  });
  it('AC-9: Case Editor payload limits (empty name, huge diff, line 0)', () => {
    const ok = { name: 'n', diff: 'd', kind: 'must_find', file: 'a.ts', start_line: 1, end_line: 2 };
    expect(EvalCaseCreate.safeParse(ok).success).toBe(true);
    expect(EvalCaseCreate.safeParse({ ...ok, name: ' ' }).success).toBe(false);
    expect(EvalCaseCreate.safeParse({ ...ok, diff: 'x'.repeat(500_001) }).success).toBe(false);
    expect(EvalCaseCreate.safeParse({ ...ok, start_line: 0 }).success).toBe(false);
  });
});

describe('stats period (SPEC-10)', () => {
  it('AC-3: period is one of 1, 7 or 30 and defaults to 30', () => {
    // AC-2/AC-3: a request without `period` covers 30 days
    expect(StatsPeriodQuery.parse({})).toEqual({ period: '30' });
    // the three periods of the spec pass unchanged
    for (const period of ['1', '7', '30']) {
      expect(StatsPeriodQuery.parse({ period })).toEqual({ period });
    }
    // AC-3: any other value is rejected, an empty and a repeated parameter (an array) included
    for (const period of ['2', '', '07', ['7', '30']]) {
      expect(StatsPeriodQuery.safeParse({ period }).success).toBe(false);
    }
  });
});
