/**
 * Resync of a non-full index runs a FULL reindex (an incremental pass keeps
 * `partial` forever); a full index still resyncs incrementally.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const runFullIndex = vi.hoisted(() => vi.fn());
const runIncremental = vi.hoisted(() => vi.fn());

vi.mock('../src/modules/repo-intel/pipeline/full.js', () => ({ runFullIndex }));
vi.mock('../src/modules/repo-intel/pipeline/incremental.js', () => ({ runIncremental }));

import { RepoIntelService, type RepoIntelServiceDeps } from '../src/modules/repo-intel/service.js';
import { MockGitClient } from '../src/adapters/mocks.js';
import type { RepoIntelRepository } from '../src/modules/repo-intel/repository.js';
import type { IndexState, IndexStatus } from '../src/modules/repo-intel/types.js';

function service(status: IndexStatus | null, git: MockGitClient) {
  const st: IndexState | null =
    status === null
      ? null
      : {
          repoId: 'r1',
          status,
          filesIndexed: 1,
          filesSkipped: 0,
          durationMs: 1,
          lastIndexedSha: 'a',
          indexerVersion: 2,
          updatedAt: new Date(),
        };
  const repo = {
    getRepoBasics: async () => ({ id: 'r1', owner: 'a', name: 'b', defaultBranch: 'main', clonePath: '/c' }),
    tryGetIndexState: async () => st,
    recordSync: async () => undefined,
  } as unknown as RepoIntelRepository;
  return new RepoIntelService({ git } as unknown as RepoIntelServiceDeps, repo);
}

beforeEach(() => {
  runFullIndex.mockReset().mockResolvedValue({ status: 'full' });
  runIncremental.mockReset().mockResolvedValue({ status: 'full' });
});

describe('RepoIntelService.resyncRepo — index kind', () => {
  it.each<IndexStatus>(['partial', 'degraded', 'failed'])('%s → full reindex after git.sync', async (status) => {
    const git = new MockGitClient({});
    await service(status, git).resyncRepo('r1');
    expect(git.syncs).toHaveLength(1);
    expect(runFullIndex).toHaveBeenCalledTimes(1);
    expect(runIncremental).not.toHaveBeenCalled();
  });

  it('full → incremental', async () => {
    await service('full', new MockGitClient({})).resyncRepo('r1');
    expect(runIncremental).toHaveBeenCalledTimes(1);
    expect(runFullIndex).not.toHaveBeenCalled();
  });
});
