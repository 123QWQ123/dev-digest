import { and, asc, eq, sql } from 'drizzle-orm';
import { PrBriefRecord } from '@devdigest/shared';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { FileRow } from './domain/facts.js';

/** A consistent view of one PR: the row and ALL its persisted files, read in one transaction. */
export interface PrSnapshot {
  prId: string;
  repoId: string;
  number: number;
  title: string;
  body: string | null;
  /** SHA the persisted files belong to (`detail_head_sha`, else `head_sha` for pre-0019 rows). */
  snapshotSha: string;
  /** The PR's current head per the last list sync (may be ahead of the snapshot). */
  headSha: string;
  filesCount: number;
  files: FileRow[];
}

export interface BriefRepoRef {
  id: string;
  owner: string;
  name: string;
}

/** Data access for `pr_brief` (json only) and the PR snapshot the brief is built from. */
export class BriefRepository {
  constructor(private db: Db) {}

  /** Cheap existence check, workspace-scoped (GET path: no file read). */
  async prExists(workspaceId: string, prId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: t.pullRequests.id })
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row !== undefined;
  }

  /**
   * PR row + every `pr_files` row in ONE repeatable-read transaction, so a concurrent detail refresh
   * cannot hand us files of one SHA with the SHA of another (AC-45).
   */
  async readSnapshot(workspaceId: string, prId: string): Promise<PrSnapshot | undefined> {
    return this.db.transaction(
      async (tx) => {
        const [pr] = await tx
          .select()
          .from(t.pullRequests)
          .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
        if (!pr) return undefined;
        const rows = await tx
          .select({
            path: t.prFiles.path,
            additions: t.prFiles.additions,
            deletions: t.prFiles.deletions,
            patch: t.prFiles.patch,
          })
          .from(t.prFiles)
          .where(eq(t.prFiles.prId, prId))
          .orderBy(asc(t.prFiles.path));
        return {
          prId: pr.id,
          repoId: pr.repoId,
          number: pr.number,
          title: pr.title,
          body: pr.body,
          snapshotSha: pr.detailHeadSha ?? pr.headSha,
          headSha: pr.headSha,
          filesCount: pr.filesCount,
          files: rows,
        };
      },
      { isolationLevel: 'repeatable read' },
    );
  }

  async getRepo(workspaceId: string, repoId: string): Promise<BriefRepoRef | undefined> {
    const [row] = await this.db
      .select({ id: t.repos.id, owner: t.repos.owner, name: t.repos.name })
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row;
  }

  /** The stored brief; unparsable json (older shape) reads as "no brief". */
  async getBrief(prId: string): Promise<PrBriefRecord | undefined> {
    const [row] = await this.db.select({ json: t.prBrief.json }).from(t.prBrief).where(eq(t.prBrief.prId, prId));
    if (!row) return undefined;
    const parsed = PrBriefRecord.safeParse(row.json);
    return parsed.success ? parsed.data : undefined;
  }

  /**
   * Single-statement upsert replacing the stored json. `cost_usd_total` (server-only, kept inside the
   * json) accumulates the KNOWN cost of every generation in the same statement; an unknown (null) cost
   * keeps the total as it was and never turns it into 0.
   */
  async upsertBrief(prId: string, record: PrBriefRecord, costUsd: number | null): Promise<void> {
    const total =
      costUsd === null
        ? sql`${t.prBrief.json}->'cost_usd_total'`
        : sql`to_jsonb(COALESCE((${t.prBrief.json}->>'cost_usd_total')::float8, 0) + ${costUsd}::float8)`;
    await this.db
      .insert(t.prBrief)
      .values({ prId, json: { ...record, cost_usd_total: costUsd } })
      .onConflictDoUpdate({
        target: t.prBrief.prId,
        set: {
          json: sql`${JSON.stringify(record)}::jsonb || jsonb_build_object('cost_usd_total', ${total})`,
        },
      });
  }
}
