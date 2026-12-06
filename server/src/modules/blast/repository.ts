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
}
