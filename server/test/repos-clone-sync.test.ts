/**
 * Clone job → last sync record (SPEC-05 AC-22). The repository is stubbed (no DB);
 * the git client is the MockGitClient.
 */
import { describe, it, expect } from 'vitest';
import { RepoService } from '../src/modules/repos/service.js';
import { MockGitClient } from '../src/adapters/mocks.js';
import type { RepoRepository } from '../src/modules/repos/repository.js';

function makeService(git: MockGitClient) {
  const calls: Array<{ repoId: string; path: string; head?: string }> = [];
  const repo = {
    updateClonePath: async (repoId: string, path: string, head?: string) => {
      calls.push({ repoId, path, head });
    },
    workspaceIdFor: async () => null,
  } as unknown as RepoRepository;
  const service = new RepoService({ git, jobs: {} } as never, repo);
  return { service, calls };
}

const payload = { repoId: 'r1', owner: 'acme', name: 'app', url: 'https://github.com/acme/app' };

describe('RepoService.runCloneJob last sync', () => {
  it('AC-22: a successful clone job records the clone path with the current HEAD', async () => {
    const { service, calls } = makeService(new MockGitClient({ head: 'abc1234' }));

    await service.runCloneJob(payload);

    expect(calls).toEqual([{ repoId: 'r1', path: '/mock/clones/acme/app', head: 'abc1234' }]);
  });

  it('AC-22: when HEAD cannot be read the clone still succeeds and no sync is recorded', async () => {
    const git = new MockGitClient({});
    git.currentHead = async () => {
      throw new Error('boom');
    };
    const { service, calls } = makeService(git);

    await service.runCloneJob(payload);

    expect(calls).toEqual([{ repoId: 'r1', path: '/mock/clones/acme/app', head: undefined }]);
  });

  it('AC-22: a failed clone records nothing', async () => {
    const git = new MockGitClient({});
    git.clone = async () => {
      throw new Error('clone failed');
    };
    const { service, calls } = makeService(git);

    await expect(service.runCloneJob(payload)).rejects.toThrow('clone failed');
    expect(calls).toHaveLength(0);
  });
});
