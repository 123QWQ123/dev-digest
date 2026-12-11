import { describe, it, expect } from 'vitest';
import { ContextService, type ContextDeps } from '../src/modules/context/service.js';
import type { ContextRepository, OwnerInfo, RepoRow } from '../src/modules/context/repository.js';
import type { ProjectDocFileInfo, ProjectDocsSource } from '../src/modules/context/ports.js';

/** Docs source over a path → text map (`null` = unreadable) that counts clone walks. */
class CountingDocs implements ProjectDocsSource {
  walks = 0;
  constructor(private files: Record<string, string | null>) {}
  async listMarkdown(): Promise<ProjectDocFileInfo[]> {
    this.walks += 1;
    return Object.entries(this.files).map(([path, text]) => ({ path, size: text?.length ?? 3_000_000, mtimeMs: 0 }));
  }
  async statMarkdown(_root: string, rel: string): Promise<ProjectDocFileInfo | null> {
    return rel in this.files ? { path: rel, size: this.files[rel]?.length ?? 3_000_000, mtimeMs: 0 } : null;
  }
  async read(_root: string, rel: string): Promise<string | null> {
    return this.files[rel] ?? null;
  }
  async write(_root: string, rel: string, content: string): Promise<boolean> {
    if (!(rel in this.files)) return false;
    this.files[rel] = content;
    return true;
  }
}

const agent: OwnerInfo = { kind: 'agent', id: 'a1', name: 'Agent' };
const repoRow = { id: 'r1', workspaceId: 'w1', clonePath: '/clone' } as RepoRow;

function setup(files: Record<string, string | null>, tokenCache = new Map<string, number | null>()) {
  const docs = new CountingDocs(files);
  let saved: string[] = [];
  const repo = {
    findRepo: async () => repoRow,
    ownerInWorkspace: async () => agent,
    listAttachments: async () => saved,
    replaceAttachments: async (_w: string, _r: string, _o: unknown, paths: string[]) => {
      saved = paths;
    },
    attachmentsForOwners: async () => saved.map((path, position) => ({ agentId: 'a1', skillId: null, path, position })),
    attachedTo: async () => [],
  } as unknown as ContextRepository;
  const deps: ContextDeps = {
    roots: ['specs', 'docs'],
    docs,
    tokenizer: { count: (text: string) => text.length },
    enabledAgentIds: async () => [],
    effectiveSkills: async () => [],
    tokenCache,
    reindex: { jobKind: 'resync', enqueue: async () => ({ id: 'j', done: Promise.resolve() }), now: () => 0, starts: new Map(), pending: new Map() },
    log: { info: () => undefined, warn: () => undefined },
  };
  return { svc: new ContextService(deps, repo), docs };
}

describe('ContextService: R1 regressions', () => {
  it('R1-2: an unreadable doc stays listed with 0 tokens but is missing and excluded from the attachment totals', async () => {
    const { svc } = setup({ 'specs/ok.md': 'abcde', 'specs/big.md': null });
    const list = await svc.list('w1', 'r1');
    expect(list.find((d) => d.path === 'specs/big.md')?.tokens).toBe(0);

    const set = await svc.setAttachments('w1', 'r1', 'agent', 'a1', ['specs/big.md', 'specs/ok.md']);
    expect(set.items.find((i) => i.path === 'specs/big.md')).toMatchObject({ missing: true, tokens: 0 });
    expect(set.total_tokens).toBe(5);
    expect(set.effective.find((e) => e.path === 'specs/big.md')?.status).toBe('missing');
    expect(set.effective.find((e) => e.path === 'specs/ok.md')?.status).toBe('included');
  });

  it('R2-1: file() refuses non-normalized paths that would resolve to a listed or unlisted file', async () => {
    const { svc } = setup({ 'specs/a.md': '# a', 'docs/a.md': '# d', 'README.md': '# r', 'private/x.md': '# p' });
    for (const p of ['docs/../README.md', 'docs/../private/x.md', 'docs/./a.md', 'docs//a.md', 'specs/../docs/a.md', 'docs\\a.md', '/docs/a.md']) {
      await expect(svc.file('w1', 'r1', p), p).rejects.toMatchObject({ code: 'invalid_path' });
    }
    await expect(svc.file('w1', 'r1', 'docs/a.md')).resolves.toMatchObject({ path: 'docs/a.md' });
  });

  it('R1-4: file() validates one path without walking the clone; PUT walks it once', async () => {
    const { svc, docs } = setup({ 'specs/a.md': '# a', 'specs/big.md': null });
    const f = await svc.file('w1', 'r1', 'specs/a.md');
    expect(f).toMatchObject({ path: 'specs/a.md', type: 'specs', content: '# a', tokens: 3 });
    expect(docs.walks).toBe(0);

    await expect(svc.file('w1', 'r1', 'README.md')).rejects.toMatchObject({ code: 'invalid_path' });
    await expect(svc.file('w1', 'r1', 'specs/nope.md')).rejects.toMatchObject({ code: 'invalid_path' });
    await expect(svc.file('w1', 'r1', 'specs/big.md')).rejects.toMatchObject({ code: 'file_unreadable' });
    expect(docs.walks).toBe(0);

    await svc.setAttachments('w1', 'r1', 'agent', 'a1', ['specs/a.md']);
    expect(docs.walks).toBe(1);
  });
});

describe('ContextService: R3-6 token cache', () => {
  it('R3-6: at capacity the oldest entry is evicted (LRU), a hit refreshes its entry, nothing is cleared wholesale', async () => {
    const cache = new Map<string, number | null>([['r1:specs/a.md:4:0', 4]]);
    for (let i = 1; i < 20_000; i++) cache.set(`dummy:${i}`, 1);
    const { svc } = setup({ 'specs/a.md': '# a\n', 'specs/b.md': '# b' }, cache);

    await svc.list('w1', 'r1');

    expect(cache.size).toBe(20_000);
    expect(cache.has('r1:specs/a.md:4:0')).toBe(true); // refreshed by the hit, so not the oldest
    expect(cache.has('dummy:1')).toBe(false); // the oldest went
    expect(cache.has('dummy:2')).toBe(true);
    expect(cache.has('r1:specs/b.md:3:0')).toBe(true);
  });
});

describe('ContextService: R5-2 bounded run-time reads', () => {
  it('R5-2: resolveForRun reads at most 16 documents at once and keeps order and statuses', async () => {
    const files: Record<string, string | null> = {};
    for (let i = 0; i < 50; i++) files[`specs/d${String(i).padStart(2, '0')}.md`] = i === 7 ? null : `# doc ${i}`;
    const { svc, docs } = setup(files);
    const paths = Object.keys(files);
    await svc.setAttachments('w1', 'r1', 'agent', 'a1', paths);

    let active = 0;
    let peak = 0;
    docs.read = async (_root: string, rel: string) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
      return files[rel] ?? null;
    };

    const out = await svc.resolveForRun('w1', 'r1', 'a1', []);

    expect(peak).toBeLessThanOrEqual(16);
    expect(peak).toBeGreaterThan(1);
    expect(out.entries.map((e) => e.path)).toEqual(paths);
    expect(out.entries[7]?.status).toBe('missing');
    expect(out.included).toHaveLength(49);
    expect(out.included[0]?.path).toBe('specs/d00.md');
  });
});

describe('ContextService: reindex and sync state', () => {
  function reindexSetup(opts: { active?: { id: string } | undefined; clonePath?: string | null; failEnqueue?: boolean; joinOnEnqueue?: boolean; failJob?: boolean } = {}) {
    let nowMs = 1_000_000;
    const enqueued: Array<[string, string]> = [];
    const infos: Array<Record<string, unknown>> = [];
    let activeJob = opts.active;
    const docs = new CountingDocs({ 'specs/a.md': '# a' });
    const repo = {
      findRepo: async () => ({ ...repoRow, clonePath: opts.clonePath === undefined ? '/clone' : opts.clonePath }),
      activeJob: async () => activeJob,
      latestJob: async () => ({ id: 'job-9', status: 'running', finishedAt: null }),
      lastSync: async () => ({ at: new Date('2026-12-10T10:00:00.000Z'), sha: 'abc1234def' }),
    } as unknown as ContextRepository;
    const deps: ContextDeps = {
      roots: ['specs'],
      docs,
      tokenizer: { count: (text: string) => text.length },
      enabledAgentIds: async () => [],
      effectiveSkills: async () => [],
      tokenCache: new Map(),
      reindex: {
        jobKind: 'repo-intel-resync',
        enqueue: async (w, r) => {
          enqueued.push([w, r]);
          if (opts.failEnqueue) throw new Error('no handler');
          await Promise.resolve();
          return {
            id: `job-${enqueued.length}`,
            done: opts.failJob ? Promise.reject(new Error('git fetch failed')) : Promise.resolve(),
            joined: opts.joinOnEnqueue,
          };
        },
        now: () => nowMs,
        starts: new Map(),
        pending: new Map(),
      },
      log: { info: (o) => void infos.push(o as Record<string, unknown>), warn: () => undefined },
    };
    return {
      svc: new ContextService(deps, repo),
      enqueued,
      infos,
      docs,
      advance: (ms: number) => {
        nowMs += ms;
      },
      setActive: (a: { id: string } | undefined) => {
        activeJob = a;
      },
    };
  }

  it('AC-13: reindex enqueues one resync job for the repo and answers its id', async () => {
    const { svc, enqueued, infos } = reindexSetup();
    await expect(svc.reindex('w1', 'r1')).resolves.toEqual({ job_id: 'job-1', joined: false });
    expect(enqueued).toEqual([['w1', 'r1']]);
    expect(infos.some((i) => i.outcome === 'started' && i.jobId === 'job-1')).toBe(true);
  });

  it('AC-17: a queued/running resync job (any route) is joined: its id, no enqueue', async () => {
    const { svc, enqueued } = reindexSetup({ active: { id: 'job-77' } });
    await expect(svc.reindex('w1', 'r1')).resolves.toEqual({ job_id: 'job-77', joined: true });
    expect(enqueued).toHaveLength(0);
  });

  it('AC-17: two concurrent reindex calls start one job', async () => {
    const { svc, enqueued } = reindexSetup();
    const [a, b] = await Promise.all([svc.reindex('w1', 'r1'), svc.reindex('w1', 'r1')]);
    expect(enqueued).toHaveLength(1);
    expect(a).toEqual({ job_id: 'job-1', joined: false });
    expect(b).toEqual({ job_id: 'job-1', joined: true });
  });

  it('R2-2: a repo-intel resync that claimed the slot first is joined, not started twice', async () => {
    const { svc, infos } = reindexSetup({ joinOnEnqueue: true });
    await expect(svc.reindex('w1', 'r1')).resolves.toEqual({ job_id: 'job-1', joined: true });
    expect(infos.some((i) => i.outcome === 'joined' && i.jobId === 'job-1')).toBe(true);
    expect(infos.some((i) => i.outcome === 'started')).toBe(false);
  });

  it('R3-5: a call that only joins records no throttle start (the next call is not 429)', async () => {
    const { svc } = reindexSetup({ joinOnEnqueue: true });
    await expect(svc.reindex('w1', 'r1')).resolves.toEqual({ job_id: 'job-1', joined: true });
    await expect(svc.reindex('w1', 'r1')).resolves.toMatchObject({ joined: true });
  });

  it('R2-5: the job is enqueued before the clone walk (doc count) resolves', async () => {
    let releaseWalk!: () => void;
    const walk = new Promise<void>((r) => (releaseWalk = r));
    const { svc, enqueued, docs } = reindexSetup();
    docs.listMarkdown = async () => {
      await walk;
      return [];
    };
    await expect(svc.reindex('w1', 'r1')).resolves.toEqual({ job_id: 'job-1', joined: false });
    expect(enqueued).toHaveLength(1);
    expect(docs.walks).toBe(0);
    releaseWalk();
  });

  it('AC-23: a second start 10 s after the first (no running job) is 429 with the 20 s left', async () => {
    const { svc, enqueued, advance } = reindexSetup();
    await svc.reindex('w1', 'r1');
    advance(10_000);
    await expect(svc.reindex('w1', 'r1')).rejects.toMatchObject({
      code: 'reindex_throttled',
      statusCode: 429,
      details: { retry_after_s: 20 },
    });
    expect(enqueued).toHaveLength(1);
    advance(20_000);
    await expect(svc.reindex('w1', 'r1')).resolves.toMatchObject({ joined: false });
  });

  it('R4-3: a job that failed does not throttle the next start; a done job still does (AC-23)', async () => {
    const failing = reindexSetup({ failJob: true });
    await failing.svc.reindex('w1', 'r1');
    await new Promise((r) => setTimeout(r, 0));
    failing.advance(1_000);
    await expect(failing.svc.reindex('w1', 'r1')).resolves.toMatchObject({ joined: false });
    expect(failing.enqueued).toHaveLength(2);

    const ok = reindexSetup();
    await ok.svc.reindex('w1', 'r1');
    await new Promise((r) => setTimeout(r, 0));
    ok.advance(1_000);
    await expect(ok.svc.reindex('w1', 'r1')).rejects.toMatchObject({ code: 'reindex_throttled' });
  });

  it('AC-16: an uncloned repo is 422 repo_not_cloned; a failed enqueue is 503 reindex_unavailable', async () => {
    await expect(reindexSetup({ clonePath: null }).svc.reindex('w1', 'r1')).rejects.toMatchObject({
      code: 'repo_not_cloned',
      statusCode: 422,
    });
    const failing = reindexSetup({ failEnqueue: true });
    await expect(failing.svc.reindex('w1', 'r1')).rejects.toMatchObject({ code: 'reindex_unavailable', statusCode: 503 });
    // A failed start does not count against the throttle window.
    failing.advance(1);
    await expect(failing.svc.reindex('w1', 'r1')).rejects.toMatchObject({ code: 'reindex_unavailable' });
  });

  it('AC-12 / AC-24: syncState returns the last sync (ISO) and the newest job without any error text', async () => {
    const { svc } = reindexSetup();
    await expect(svc.syncState('w1', 'r1')).resolves.toEqual({
      last_synced_at: '2026-12-10T10:00:00.000Z',
      last_synced_sha: 'abc1234def',
      job: { id: 'job-9', status: 'running', finished_at: null },
    });
  });
});

describe('ContextService.resolveForBrief', () => {
  it('R1-6 / R4-4: stops reading once the cap is reached; the crossing doc is cut so the total never exceeds it', async () => {
    const big = 'x'.repeat(100_000);
    const files: Record<string, string> = {};
    const paths: string[] = [];
    for (let i = 0; i < 40; i++) {
      const p = `specs/d${String(i).padStart(2, '0')}.md`;
      files[p] = big;
      paths.push(p);
    }
    const { svc, deps } = setupForBrief(files, paths);
    const reads: string[] = [];
    const read = deps.docs.read.bind(deps.docs);
    deps.docs.read = async (root, rel) => {
      reads.push(rel);
      return read(root, rel);
    };

    const out = await svc.resolveForBrief('w1', 'r1');

    // 256_000 chars cap: 100k + 100k + 56k (cut); the next batch is never read.
    expect(out.map((d) => d.path)).toEqual(['specs/d00.md', 'specs/d01.md', 'specs/d02.md']);
    expect(out.map((d) => d.text.length)).toEqual([100_000, 100_000, 56_000]);
    expect(out.reduce((n, d) => n + d.text.length, 0)).toBe(256_000);
    expect(reads.length).toBeLessThanOrEqual(16);
  });
});

function setupForBrief(files: Record<string, string | null>, attached: string[]) {
  const docs = new CountingDocs(files);
  const repo = {
    findRepo: async () => repoRow,
    attachedPathsForOwners: async () => attached,
  } as unknown as ContextRepository;
  const deps: ContextDeps = {
    roots: ['specs', 'docs'],
    docs,
    tokenizer: { count: (text: string) => text.length },
    enabledAgentIds: async () => ['a1'],
    effectiveSkills: async () => [],
    tokenCache: new Map(),
    reindex: { jobKind: 'resync', enqueue: async () => ({ id: 'j', done: Promise.resolve() }), now: () => 0, starts: new Map(), pending: new Map() },
    log: { info: () => undefined, warn: () => undefined },
  };
  return { svc: new ContextService(deps, repo), deps: deps as ContextDeps & { docs: CountingDocs } };
}
