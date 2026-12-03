import { describe, it, expect } from 'vitest';
import type { StructuredRequest, StructuredResult } from '@devdigest/shared';
import { IntentService, type InFlightEntry } from '../src/modules/intent/service.js';
import type {
  IntentRepository,
  IntentValues,
  PullRow,
  RepoRow,
  StoredIntent,
} from '../src/modules/intent/repository.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import { ConfigError } from '../src/platform/errors.js';

/**
 * IntentService without a database: the repository is an in-memory fake (the
 * service takes it as a constructor argument), so derive / cache / stale /
 * in-flight / error mapping run in the unit suite.
 */

const SECRET_BODY = 'Adds retry handling to the job runner. closes #12. Plan: docs/plans/retries.md';
const PLAN_TEXT = 'PLAN-SECRET-TEXT: retries with backoff';
const FIXTURE = {
  summary: 'Adds retries to the job runner',
  in_scope: ['retry loop'],
  out_of_scope: ['logging cleanup'],
  confidence: 'high',
  confidence_note: 'plan + issue present',
};

const pull = {
  id: 'pr-1',
  workspaceId: 'ws-1',
  repoId: 'repo-1',
  number: 5,
  title: 'Add retries',
  headSha: 'sha-1',
  body: SECRET_BODY,
} as unknown as PullRow;
const repoRow = { id: 'repo-1', workspaceId: 'ws-1', owner: 'acme', name: 'w', clonePath: '/c' } as unknown as RepoRow;

class FakeRepo {
  stored: StoredIntent | undefined;
  total: number | null = null;
  upserts = 0;
  async getPull(ws: string, id: string) {
    return ws === 'ws-1' && id === 'pr-1' ? pull : undefined;
  }
  async getRepo() {
    return repoRow;
  }
  async listCommitMessages() {
    return ['feat: retries'];
  }
  async getPrFiles() {
    return [];
  }
  async getIntent() {
    return this.stored;
  }
  async upsertIntent(prId: string, v: IntentValues): Promise<StoredIntent> {
    this.upserts += 1;
    if (v.costUsd != null) this.total = (this.total ?? 0) + v.costUsd;
    this.stored = {
      prId,
      summary: v.summary,
      inScope: v.inScope,
      outOfScope: v.outOfScope,
      headSha: v.headSha,
      derivedAt: new Date(0),
      confidence: v.confidence,
      sources: v.sources,
      promptTokens: v.promptTokens,
      provider: v.provider,
      model: v.model,
    };
    return this.stored;
  }
}

class GatedLLM extends MockLLMProvider {
  release!: () => void;
  override async completeStructured<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    await new Promise<void>((r) => (this.release = r));
    return super.completeStructured(req);
  }
}

function setup(opts: { llm?: MockLLMProvider; llmThrows?: Error; head?: string } = {}) {
  const repo = new FakeRepo();
  const llm = opts.llm ?? new MockLLMProvider('openai', { structuredBySchema: { Intent: FIXTURE } });
  const git = new MockGitClient({ filesAt: { 'docs/plans/retries.md': PLAN_TEXT } });
  const logs: unknown[] = [];
  const service = new IntentService(
    {
      llm: async () => {
        if (opts.llmThrows) throw opts.llmThrows;
        return llm;
      },
      git: () => git,
      github: async () => new MockGitHubClient(),
      resolveModel: async () => ({ provider: 'openai', model: 'm' }) as never,
      countTokens: (t) => t.length,
      inFlight: new Map<string, InFlightEntry>(),
      log: { info: (o) => logs.push(o), warn: (o) => logs.push(o) },
    },
    repo as unknown as IntentRepository,
  );
  return { service, repo, llm, git, logs };
}

const calls = (llm: MockLLMProvider) => llm.calls.filter((c) => c.method === 'completeStructured');

describe('IntentService', () => {
  it('derives from description, issue, plan, commits and outline; sends requireParameters', async () => {
    const { service, llm, git } = setup();
    expect(await service.get('ws-1', 'pr-1')).toBeNull();
    const out = await service.derive('ws-1', 'pr-1', {});
    expect(out.intent).toBe('Adds retries to the job runner');
    expect(out.stale).toBe(false);
    expect(out.sources.map((s) => s.kind)).toEqual(['title', 'description', 'issue', 'plan', 'commits', 'outline']);
    expect(out.confidence).toBe('high');
    expect(git.fetchedPulls).toEqual([5]);
    const req = calls(llm)[0]!.req as StructuredRequest<unknown>;
    expect(req.requireParameters).toBe(true);
    expect(req.schemaName).toBe('Intent');
    expect(req.messages[1]!.content).toContain('<untrusted source="plan-docs/plans/retries.md">');
  });

  it('second derive without force reuses the stored intent (no new LLM call)', async () => {
    const { service, llm } = setup();
    await service.derive('ws-1', 'pr-1', {});
    await service.derive('ws-1', 'pr-1', {});
    expect(calls(llm)).toHaveLength(1);
    await service.derive('ws-1', 'pr-1', { force: true });
    expect(calls(llm)).toHaveLength(2);
  });

  it('get() reports stale when the PR head moved', async () => {
    const { service } = setup();
    await service.derive('ws-1', 'pr-1', {});
    (pull as { headSha: string }).headSha = 'sha-2';
    try {
      expect((await service.get('ws-1', 'pr-1'))?.stale).toBe(true);
    } finally {
      (pull as { headSha: string }).headSha = 'sha-1';
    }
  });

  it('other workspace → 404', async () => {
    const { service } = setup();
    await expect(service.derive('ws-2', 'pr-1', {})).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.get('ws-2', 'pr-1')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('classifier failure → 502 with a model hint on a 404 no-endpoint error', async () => {
    const bad = new MockLLMProvider('openai', {});
    bad.completeStructured = async () => {
      throw Object.assign(new Error('No endpoints found'), { status: 404 });
    };
    const { service } = setup({ llm: bad });
    await expect(service.derive('ws-1', 'pr-1', {})).rejects.toMatchObject({
      statusCode: 502,
      code: 'external_service_error',
      message: expect.stringContaining('Settings → Models'),
    });
  });

  it('missing provider key → 422 llm_key_missing with the provider', async () => {
    const { service } = setup({ llmThrows: new ConfigError('OPENAI_API_KEY is not configured') });
    await expect(service.derive('ws-1', 'pr-1', {})).rejects.toMatchObject({
      statusCode: 422,
      code: 'llm_key_missing',
      details: { provider: 'openai' },
    });
  });

  it('two concurrent force derivations: the second gets 409; a non-force request joins', async () => {
    const llm = new GatedLLM('openai', { structuredBySchema: { Intent: FIXTURE } });
    const { service } = setup({ llm });
    const first = service.derive('ws-1', 'pr-1', { force: true });
    await new Promise((r) => setTimeout(r, 10));
    await expect(service.derive('ws-1', 'pr-1', { force: true })).rejects.toMatchObject({ statusCode: 409 });
    const joined = service.derive('ws-1', 'pr-1', {});
    llm.release();
    const [a, b] = await Promise.all([first, joined]);
    expect(a.intent).toBe(b.intent);
    expect(calls(llm)).toHaveLength(1);
  });

  it('getOrDerive: miss → derived, then hit', async () => {
    const { service } = setup();
    const diff = await new MockGitClient().diff();
    const a = await service.getOrDerive('ws-1', pull, repoRow, diff);
    expect(a.cache).toBe('derived');
    expect(a.promptTokens.system).toBeGreaterThan(0);
    const b = await service.getOrDerive('ws-1', pull, repoRow, diff);
    expect(b.cache).toBe('hit');
  });

  it('logs and stored sources never contain description, issue or plan text', async () => {
    const { service, logs, repo } = setup();
    await service.derive('ws-1', 'pr-1', {});
    const blob = JSON.stringify([logs, repo.stored?.sources]);
    expect(blob).not.toContain('Adds retry handling');
    expect(blob).not.toContain('mock issue');
    expect(blob).not.toContain('PLAN-SECRET-TEXT');
    expect(blob).toContain('docs/plans/retries.md');
  });

  it('unreadable plan (mock returns empty) → unresolved, confidence capped at medium', async () => {
    const { service, git } = setup();
    (git as unknown as { opts: { filesAt: Record<string, string> } }).opts.filesAt = {};
    const out = await service.derive('ws-1', 'pr-1', {});
    expect(out.sources.find((s) => s.kind === 'plan')?.status).toBe('unresolved');
    expect(out.confidence).toBe('medium');
  });
});
