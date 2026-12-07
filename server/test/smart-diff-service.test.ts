import { describe, it, expect, vi } from 'vitest';
import { SmartDiffService, type SmartDiffRepo } from '../src/modules/smart-diff/service.js';
import { NotFoundError } from '../src/platform/errors.js';

/** SmartDiffService without a database: the repository is a stub passed to the constructor. */

function stubRepo(over: Partial<SmartDiffRepo> = {}) {
  const repo = {
    findPr: vi.fn(async () => ({ id: 'pr-1' })),
    listFiles: vi.fn(async () => [{ path: 'src/a.ts', additions: 2, deletions: 1 }]),
    listReviewRows: vi.fn(async () => []),
    listFindings: vi.fn(async () => []),
    ...over,
  };
  return repo as typeof repo & SmartDiffRepo;
}

describe('SmartDiffService.get', () => {
  it('throws NotFoundError for an unknown / foreign PR', async () => {
    const repo = stubRepo({ findPr: vi.fn(async () => undefined) });
    await expect(new SmartDiffService(repo).get('ws', 'pr-x')).rejects.toBeInstanceOf(NotFoundError);
    expect(repo.listFiles).not.toHaveBeenCalled();
  });

  it('loads findings of only the newest review per agent', async () => {
    const repo = stubRepo({
      // newest-first: A-new, B, A-old
      listReviewRows: vi.fn(async () => [
        { id: 'a-new', prId: 'pr-1', agentId: 'A' },
        { id: 'b', prId: 'pr-1', agentId: 'B' },
        { id: 'a-old', prId: 'pr-1', agentId: 'A' },
      ]),
      listFindings: vi.fn(async () => [{ file: 'src/a.ts', startLine: 4, dismissed: false }]),
    });
    const out = await new SmartDiffService(repo).get('ws', 'pr-1');
    expect(repo.listFindings).toHaveBeenCalledWith(['a-new', 'b']);
    expect(out.groups[0]!.files[0]!.finding_lines).toEqual([4]);
    expect(out.round_review_ids).toEqual(['a-new', 'b']);
  });

  it('skips the findings query without reviews and still returns all 5 groups', async () => {
    const repo = stubRepo();
    const out = await new SmartDiffService(repo).get('ws', 'pr-1');
    expect(repo.listFindings).not.toHaveBeenCalled();
    expect(out.groups).toHaveLength(5);
    expect(out.groups[0]!.files[0]!.finding_lines).toEqual([]);
    expect(out.round_review_ids).toEqual([]);
  });
});
