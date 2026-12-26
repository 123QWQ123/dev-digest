import { describe, expect, it } from 'vitest';
import { learnContent, learnSources } from '../src/modules/reviews/domain/learn.js';
import { memoryJsonl } from '../src/modules/ci/domain/memory.js';
import { buildCiFiles } from '../src/modules/ci/domain/files.js';
import { MEMORY_PATH } from '../src/modules/ci/constants.js';
import { learnFinding, type LearnRepo } from '../src/modules/reviews/findings.js';
import { REDACTED } from '../src/modules/reviews/redact.js';
import type { MemoryRow } from '../src/modules/reviews/repository.js';

const finding = {
  id: 'f-1',
  title: '  Hardcoded Stripe secret key \n',
  rationale: '\nA live Stripe key is committed in source.  ',
  file: 'src/config.ts',
  startLine: 11,
  endLine: 12,
};

describe('Learn record (SPEC-08 AC-35)', () => {
  it('builds the content from the trimmed title and rationale', () => {
    // Expected: title, blank line, rationale — both trimmed.
    expect(learnContent(finding)).toBe(
      'Hardcoded Stripe secret key\n\nA live Stripe key is committed in source.',
    );
  });

  it('records the run, agent, PR and file:line as sources', () => {
    const out = learnSources(finding, { runId: 'run-1', agentId: 'agent-1' }, { id: 'pr-1', number: 482 });
    // Expected: everything needed to trace the record back to the finding that produced it.
    expect(out).toEqual({
      finding_id: 'f-1',
      run_id: 'run-1',
      agent_id: 'agent-1',
      pr_id: 'pr-1',
      pr_number: 482,
      location: 'src/config.ts:11-12',
    });
  });

  it('writes a single line as file:line', () => {
    const out = learnSources({ ...finding, endLine: 11 }, { runId: null, agentId: null }, { id: 'p', number: 1 });
    // Expected: no "11-11" range for a one-line finding; a missing run/agent stays null.
    expect(out.location).toBe('src/config.ts:11');
    expect(out.run_id).toBeNull();
  });
});

const record = {
  id: 'm-1',
  content: 'Hardcoded key\n\nMove it to env.',
  scope: 'repo' as const,
  kind: 'learning' as const,
  status: 'draft' as const,
  origin: 'finding' as const,
  originRef: 'f-1',
  author: 'Local User',
  createdAt: new Date('2026-12-18T10:00:00.000Z'),
};

describe('memory.jsonl (SPEC-09 AC-8)', () => {
  it('is empty with no records', () => {
    // Expected: 0 bytes.
    expect(memoryJsonl([])).toBe('');
  });

  it('writes one JSON object per line with the exported fields', () => {
    const text = memoryJsonl([record, { ...record, id: 'm-2', originRef: 'f-2' }]);
    const lines = text.split('\n').filter(Boolean);
    // Expected: one line per record, newline-terminated, newlines inside content escaped by JSON.
    expect(lines).toHaveLength(2);
    expect(text.endsWith('\n')).toBe(true);
    const [first = ''] = lines;
    expect(JSON.parse(first)).toEqual({
      id: 'm-1',
      content: 'Hardcoded key\n\nMove it to env.',
      scope: 'repo',
      kind: 'learning',
      status: 'draft',
      origin: 'finding',
      origin_ref: 'f-1',
      author: 'Local User',
      created_at: '2026-12-18T10:00:00.000Z',
    });
  });

  it('puts the given memory text into the exported bundle', () => {
    const files = buildCiFiles({
      manifestText: 'name: a',
      agentSlug: 'a',
      skills: [],
      workflow: 'on: pull_request',
      runner: '',
      memory: '{"id":"m-1"}\n',
    });
    // Expected: the memory file carries the records instead of being empty.
    expect(files.find((f) => f.path === MEMORY_PATH)?.contents).toBe('{"id":"m-1"}\n');
  });
});

describe('learnFinding redaction', () => {
  it('stores the memory text with known credentials redacted', async () => {
    const key = `sk_live_${'a'.repeat(24)}`;
    const inserted: { content?: string } = {};
    // Fake repository: only the calls learnFinding makes; the insert echoes the values back as a row.
    const repo: LearnRepo = {
      findingContext: async () => ({
        finding: { ...finding, title: 'Hardcoded Stripe key', rationale: `The key ${key} is committed.` },
        review: { runId: 'run-1', agentId: 'agent-1' },
        pull: { id: 'pr-1', number: 7, repoId: 'repo-1', workspaceId: 'ws-1' },
      }),
      memoryForFinding: async () => undefined,
      userName: async () => 'Dev',
      insertLearned: async (v) => {
        inserted.content = v.content;
        const at = new Date('2026-12-19T00:00:00Z');
        const row: MemoryRow = {
          id: 'm-1',
          workspaceId: v.workspaceId,
          repoId: v.repoId,
          scope: v.scope,
          kind: v.kind,
          status: v.status,
          content: v.content,
          embedding: null,
          confidence: null,
          sources: v.sources,
          author: v.author,
          origin: v.origin,
          originRef: v.findingId,
          createdAt: at,
          updatedAt: at,
          lastUsedAt: null,
        };
        return row;
      },
    };

    const out = await learnFinding(repo, 'ws-1', 'u-1', 'f-1');

    // Expected: the live key never reaches the DB row or the returned record; the rest of the text stays.
    expect(inserted.content).toBe(`Hardcoded Stripe key\n\nThe key ${REDACTED} is committed.`);
    expect(out.memory.content).not.toContain(key);
  });
});
