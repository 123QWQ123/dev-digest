import type { SmartDiffResponse } from '@devdigest/shared';
import { NotFoundError } from '../../platform/errors.js';
import { latestReviewPerAgent } from '../pulls/index.js';
import type { SmartDiffRepository } from './repository.js';
import { buildSmartDiff } from './index.js';

export type SmartDiffRepo = Pick<
  SmartDiffRepository,
  'findPr' | 'listFiles' | 'listReviewRows' | 'listFindings'
>;

/** Smart Diff use case. No model, GitHub or git dependency: persisted rows only. */
export class SmartDiffService {
  constructor(private repo: SmartDiffRepo) {}

  async get(workspaceId: string, prId: string): Promise<SmartDiffResponse> {
    if (!(await this.repo.findPr(workspaceId, prId))) {
      throw new NotFoundError('Pull request not found');
    }
    const [files, reviewRows] = await Promise.all([
      this.repo.listFiles(prId),
      this.repo.listReviewRows(prId),
    ]);
    // "Latest round" is a pure decision, not SQL.
    const roundIds = latestReviewPerAgent(reviewRows).get(prId) ?? [];
    const findings = roundIds.length > 0 ? await this.repo.listFindings(roundIds) : [];
    return { ...buildSmartDiff(files, findings), round_review_ids: roundIds };
  }
}
