import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { ReviewRoundRow } from '../pulls/index.js';
import type { SmartDiffSourceFile, SmartDiffSourceFinding } from './index.js';

/**
 * Smart Diff data access (read-only): the workspace-scoped PR lookup plus the persisted
 * `pr_files`, the `kind='review'` rows and their findings. Returns mapped plain types only.
 */
export class SmartDiffRepository {
  constructor(private db: Db) {}

  /** Workspace-scoped existence check — a PR of another workspace is "not found". */
  async findPr(workspaceId: string, prId: string): Promise<{ id: string } | undefined> {
    const [row] = await this.db
      .select({ id: t.pullRequests.id })
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  /** Persisted changed files in stored order (the client re-orders by GitHub order). */
  listFiles(prId: string): Promise<SmartDiffSourceFile[]> {
    return this.db
      .select({
        path: t.prFiles.path,
        additions: t.prFiles.additions,
        deletions: t.prFiles.deletions,
      })
      .from(t.prFiles)
      .where(eq(t.prFiles.prId, prId));
  }

  /** `kind='review'` rows of the PR, newest first (input of `latestReviewPerAgent`); `id` breaks createdAt ties. */
  listReviewRows(prId: string): Promise<ReviewRoundRow[]> {
    return this.db
      .select({ id: t.reviews.id, prId: t.reviews.prId, agentId: t.reviews.agentId })
      .from(t.reviews)
      .where(and(eq(t.reviews.prId, prId), eq(t.reviews.kind, 'review')))
      .orderBy(desc(t.reviews.createdAt), desc(t.reviews.id));
  }

  async listFindings(reviewIds: string[]): Promise<SmartDiffSourceFinding[]> {
    const rows = await this.db
      .select({
        file: t.findings.file,
        startLine: t.findings.startLine,
        dismissedAt: t.findings.dismissedAt,
      })
      .from(t.findings)
      .where(inArray(t.findings.reviewId, reviewIds));
    return rows.map((r) => ({
      file: r.file,
      startLine: r.startLine,
      dismissed: r.dismissedAt != null,
    }));
  }
}
