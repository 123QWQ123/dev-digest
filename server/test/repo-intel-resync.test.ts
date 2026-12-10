/**
 * Manual resync — `RepoIntelService.resyncRepo`.
 *
 * Resync = fetch latest from origin (advance the clone), THEN delegate to the
 * incremental indexer. These tests assert the WIRING:
 *   - git.sync is called with the repo's `default_branch` before indexing
 *     (a resync, never a re-clone),
 *   - it degrades (never throws) when there's no clone or the fetch fails.
 *
 * The incremental slice itself is covered by indexer-pipeline.test.ts, so the
 * happy path here takes the cheap `sha_unchanged` branch — it exercises the
 * sync→delegate handoff without re-running the parse.
 */
import { describe, it, expect } from 'vitest';
import { RepoIntelService } from '../src/modules/repo-intel/service.js';
import { MockGitClient } from '../src/adapters/mocks.js';
import { INDEXER_VERSION, RESYNC_JOB_KIND } from '../src/modules/repo-intel/constants.js';
import type { RepoIntelRepository } from '../src/modules/repo-intel/repository.js';
import type { IndexState } from '../src/modules/repo-intel/types.js';
import type { Container } from '../src/platform/container.js';

interface Basics {
  id: string;
  owner: string;
  name: string;
  defaultBranch: string;
  clonePath: string | null;
}

/** Build a service with a stubbed repository (no DB) + a MockGitClient. */
function makeService(opts: { basics: Basics | null; state?: IndexState | null; git: MockGitClient }) {
  let state = opts.state ?? null;
  const touched = { n: 0 };
  const recorded: Array<{ repoId: string; sha: string; at: Date }> = [];
  const handlers = new Map<string, (payload: unknown) => Promise<void>>();
  const repo = {
    recordSync: async (repoId: string, sha: string, at: Date) => {
      recorded.push({ repoId, sha, at });
    },
    getRepoBasics: async () => opts.basics,
    tryGetIndexState: async () => state,
    touchIndexState: async () => {
      touched.n += 1;
      if (state) state = { ...state, updatedAt: new Date() };
    },
  } as unknown as RepoIntelRepository;

  const container = {
    git: opts.git,
    jobs: { register: (kind: string, h: (payload: unknown) => Promise<void>) => handlers.set(kind, h) },
    depgraph: { buildEdges: async () => [] },
    tokenizer: { count: (text: string) => Math.ceil(text.length / 4) },
  } as unknown as Container;

  const service = new RepoIntelService(container, repo);
  return { service, touched, recorded, handlers };
}

function stateAt(sha: string): IndexState {
  return {
    repoId: 'r1',
    status: 'full',
    filesIndexed: 3,
    filesSkipped: 0,
    durationMs: 1,
    lastIndexedSha: sha,
    indexerVersion: INDEXER_VERSION,
    updatedAt: new Date(),
  };
}

describe('RepoIntelService.resyncRepo', () => {
  it('fetches the default branch, then delegates to the incremental indexer', async () => {
    const git = new MockGitClient({ head: 'sha-1', syncedHead: 'sha-1' });
    const { service, touched } = makeService({
      basics: { id: 'r1', owner: 'acme', name: 'app', defaultBranch: 'develop', clonePath: '/mock/clone' },
      state: stateAt('sha-1'),
      git,
    });

    const result = await service.resyncRepo('r1');

    // Resync advanced the clone against the repo's own default branch…
    expect(git.syncs).toHaveLength(1);
    expect(git.syncs[0]!.branch).toBe('develop');
    // …and the incremental pass ran (sha unchanged → touched, no error).
    expect(result.reason).toBe('sha_unchanged');
    expect(touched.n).toBe(1);
  });

  it('degrades to no_clone WITHOUT fetching when the repo is not cloned', async () => {
    const git = new MockGitClient({});
    const { service } = makeService({
      basics: { id: 'r1', owner: 'acme', name: 'app', defaultBranch: 'main', clonePath: null },
      git,
    });

    const result = await service.resyncRepo('r1');

    expect(result.status).toBe('degraded');
    expect(result.reason).toBe('no_clone');
    expect(git.syncs).toHaveLength(0);
  });

  it('degrades to sync_failed (never throws) when the fetch errors', async () => {
    const git = new MockGitClient({});
    git.sync = async () => {
      throw new Error('network down');
    };
    const { service } = makeService({
      basics: { id: 'r1', owner: 'acme', name: 'app', defaultBranch: 'main', clonePath: '/mock/clone' },
      git,
    });

    const result = await service.resyncRepo('r1');

    expect(result.status).toBe('degraded');
    expect(result.reason).toMatch(/^sync_failed:/);
  });
});

describe('resync: last sync record and job outcome', () => {
  const cloned = { id: 'r1', owner: 'acme', name: 'app', defaultBranch: 'main', clonePath: '/mock/clone' };

  it('AC-22: a successful resync records time + HEAD sha', async () => {
    const git = new MockGitClient({ head: 'sha-1', syncedHead: 'sha-2' });
    const { service, recorded } = makeService({ basics: cloned, state: stateAt('sha-2'), git });

    await service.resyncRepo('r1');

    expect(recorded).toHaveLength(1);
    expect(recorded[0]!.repoId).toBe('r1');
    expect(recorded[0]!.sha).toBe('sha-2');
    expect(recorded[0]!.at).toBeInstanceOf(Date);
  });

  it('AC-22: a failed resync (no clone / fetch error) records nothing', async () => {
    const noClone = makeService({ basics: { ...cloned, clonePath: null }, git: new MockGitClient({}) });
    await noClone.service.resyncRepo('r1');

    const git = new MockGitClient({});
    git.sync = async () => {
      throw new Error('network down');
    };
    const failing = makeService({ basics: cloned, git });
    await failing.service.resyncRepo('r1');

    expect(noClone.recorded).toHaveLength(0);
    expect(failing.recorded).toHaveLength(0);
  });

  it('AC-16: the resync job handler fails the job when there is no clone', async () => {
    const { service, handlers } = makeService({
      basics: { ...cloned, clonePath: null },
      git: new MockGitClient({}),
    });
    service.registerIndexJobHandlers();

    await expect(handlers.get(RESYNC_JOB_KIND)!({ repoId: 'r1' })).rejects.toThrow('resync_no_clone');
  });

  it('AC-16: the resync job handler fails the job with a fixed text when git sync fails', async () => {
    const git = new MockGitClient({});
    git.sync = async () => {
      throw new Error('fatal: could not read from https://token@github.com');
    };
    const { service, handlers } = makeService({ basics: cloned, git });
    service.registerIndexJobHandlers();

    await expect(handlers.get(RESYNC_JOB_KIND)!({ repoId: 'r1' })).rejects.toThrow(/^resync_sync_failed$/);
  });

  it('AC-16: the resync job handler succeeds when the sync and index pass finish', async () => {
    const git = new MockGitClient({ head: 'sha-1', syncedHead: 'sha-1' });
    const { service, handlers } = makeService({ basics: cloned, state: stateAt('sha-1'), git });
    service.registerIndexJobHandlers();

    await expect(handlers.get(RESYNC_JOB_KIND)!({ repoId: 'r1' })).resolves.toBeUndefined();
  });
});

describe('R1-1: POST /repos/:id/resync joins an active job', () => {
  function makeEnqueueService(activeId: string | null) {
    const enqueued: Array<{ ws: string; kind: string; payload: unknown; key: string }> = [];
    const lookups: Array<{ ws: string; repoId: string; kind: string }> = [];
    const repo = {
      activeJobId: async (ws: string, repoId: string, kind: string) => {
        lookups.push({ ws, repoId, kind });
        return activeId;
      },
    } as unknown as RepoIntelRepository;
    const container = {
      jobs: {
        enqueueOnce: async (ws: string, kind: string, payload: unknown, key: string) => {
          enqueued.push({ ws, kind, payload, key });
          return { id: 'new-job', joined: false };
        },
      },
    } as unknown as Container;
    return { service: new RepoIntelService(container, repo), enqueued, lookups };
  }

  it('R1-1: returns the queued/running job id and enqueues nothing', async () => {
    const { service, enqueued, lookups } = makeEnqueueService('active-job');
    expect(await service.enqueueResync('w1', 'r1')).toBe('active-job');
    expect(enqueued).toHaveLength(0);
    expect(lookups).toEqual([{ ws: 'w1', repoId: 'r1', kind: RESYNC_JOB_KIND }]);
  });

  it('R1-1: enqueues a new resync job when none is active', async () => {
    const { service, enqueued } = makeEnqueueService(null);
    expect(await service.enqueueResync('w1', 'r1')).toBe('new-job');
    expect(enqueued).toEqual([{ ws: 'w1', kind: RESYNC_JOB_KIND, payload: { repoId: 'r1' }, key: 'r1' }]);
  });
});
