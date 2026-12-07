import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/** Blast-radius data access (read-only): the workspace-scoped PR lookup and its persisted changed files. */
export class BlastRepository {
  constructor(private db: Db) {}

  /** Workspace-scoped lookup — a PR of another workspace is "not found". */
  async findPr(workspaceId: string, prId: string): Promise<{ id: string; repoId: string } | undefined> {
    const [row] = await this.db
      .select({ id: t.pullRequests.id, repoId: t.pullRequests.repoId })
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  /** Persisted changed file paths of the PR. */
  async listFilePaths(prId: string): Promise<string[]> {
    const rows = await this.db
      .select({ path: t.prFiles.path })
      .from(t.prFiles)
      .where(eq(t.prFiles.prId, prId));
    return rows.map((r) => r.path);
  }

  /** Workspace-scoped PR with what the GitHub history lookup needs (number, head sha, repo coordinates). */
  async findPrWithRepo(
    workspaceId: string,
    prId: string,
  ): Promise<{ id: string; number: number; headSha: string; owner: string; name: string } | undefined> {
    const [row] = await this.db
      .select({
        id: t.pullRequests.id,
        number: t.pullRequests.number,
        headSha: t.pullRequests.headSha,
        owner: t.repos.owner,
        name: t.repos.name,
      })
      .from(t.pullRequests)
      .innerJoin(t.repos, eq(t.repos.id, t.pullRequests.repoId))
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  /** Changed files with line counts (for churn ordering). */
  async listChangedFiles(prId: string): Promise<{ path: string; additions: number; deletions: number }[]> {
    return this.db
      .select({ path: t.prFiles.path, additions: t.prFiles.additions, deletions: t.prFiles.deletions })
      .from(t.prFiles)
      .where(eq(t.prFiles.prId, prId));
  }
}
