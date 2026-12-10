import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { ContextOwnerKind } from '@devdigest/shared';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { RepoRow } from '../../db/rows.js';

export type { RepoRow };

export interface OwnerRef {
  kind: ContextOwnerKind;
  id: string;
}

export interface OwnerInfo extends OwnerRef {
  name: string;
}

/** One saved attachment of an owner (agent or skill), in position order. */
export interface AttachmentRow {
  agentId: string | null;
  skillId: string | null;
  path: string;
  position: number;
}

/** Which owners reference a path (for the catalog's "attached to" column). */
export interface AttachedToRow {
  path: string;
  kind: ContextOwnerKind;
  id: string;
  name: string;
}

/** A job row reduced to what the Project Context page needs (never the error text). */
export interface JobInfo {
  id: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  finishedAt: Date | null;
}

/**
 * Data access for `project_context_attachments`. Every query is scoped by workspace_id;
 * owners (agents / skills) are verified against the workspace before any write.
 */
export class ContextRepository {
  constructor(private db: Db) {}

  async findRepo(workspaceId: string, repoId: string): Promise<RepoRow | undefined> {
    const [repo] = await this.db
      .select()
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return repo;
  }

  /** The agent / skill if it exists in the workspace. */
  async ownerInWorkspace(workspaceId: string, kind: ContextOwnerKind, id: string): Promise<OwnerInfo | undefined> {
    if (kind === 'agent') {
      const [row] = await this.db
        .select({ id: t.agents.id, name: t.agents.name })
        .from(t.agents)
        .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.id, id)));
      return row ? { kind, id: row.id, name: row.name } : undefined;
    }
    const [row] = await this.db
      .select({ id: t.skills.id, name: t.skills.name })
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)));
    return row ? { kind, id: row.id, name: row.name } : undefined;
  }

  private ownerCond(owner: OwnerRef) {
    return owner.kind === 'agent'
      ? eq(t.projectContextAttachments.agentId, owner.id)
      : eq(t.projectContextAttachments.skillId, owner.id);
  }

  /** Attached paths of one owner for the repo, in saved order. */
  async listAttachments(workspaceId: string, repoId: string, owner: OwnerRef): Promise<string[]> {
    const rows = await this.db
      .select({ path: t.projectContextAttachments.path })
      .from(t.projectContextAttachments)
      .where(
        and(
          eq(t.projectContextAttachments.workspaceId, workspaceId),
          eq(t.projectContextAttachments.repoId, repoId),
          this.ownerCond(owner),
        ),
      )
      .orderBy(asc(t.projectContextAttachments.position));
    return rows.map((r) => r.path);
  }

  /**
   * Replace the owner's set for the repo with `paths` (array order = position), atomically.
   * Overlapping saves for one (repo, owner) are serialized by a transaction-scoped advisory lock:
   * under READ COMMITTED a bare delete+insert lets two PUTs interleave (unique violation or a merged
   * set), so the final set is always the last committed PUT.
   */
  async replaceAttachments(workspaceId: string, repoId: string, owner: OwnerRef, paths: string[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`context-attachments:${repoId}:${owner.kind}:${owner.id}`}))`);
      await tx
        .delete(t.projectContextAttachments)
        .where(
          and(
            eq(t.projectContextAttachments.workspaceId, workspaceId),
            eq(t.projectContextAttachments.repoId, repoId),
            this.ownerCond(owner),
          ),
        );
      if (paths.length === 0) return;
      await tx.insert(t.projectContextAttachments).values(
        paths.map((path, position) => ({
          workspaceId,
          repoId,
          agentId: owner.kind === 'agent' ? owner.id : null,
          skillId: owner.kind === 'skill' ? owner.id : null,
          path,
          position,
        })),
      );
    });
  }

  /** Attachments of an agent and of a set of skills for the repo (all in one query). */
  async attachmentsForOwners(
    workspaceId: string,
    repoId: string,
    agentId: string | null,
    skillIds: string[],
  ): Promise<AttachmentRow[]> {
    const conds = [];
    if (agentId) conds.push(eq(t.projectContextAttachments.agentId, agentId));
    if (skillIds.length > 0) conds.push(inArray(t.projectContextAttachments.skillId, skillIds));
    if (conds.length === 0) return [];
    return this.db
      .select({
        agentId: t.projectContextAttachments.agentId,
        skillId: t.projectContextAttachments.skillId,
        path: t.projectContextAttachments.path,
        position: t.projectContextAttachments.position,
      })
      .from(t.projectContextAttachments)
      .where(
        and(
          eq(t.projectContextAttachments.workspaceId, workspaceId),
          eq(t.projectContextAttachments.repoId, repoId),
          or(...conds),
        ),
      )
      .orderBy(asc(t.projectContextAttachments.position));
  }

  /** Distinct attached paths of a set of agents and skills for the repo (one query). */
  async attachedPathsForOwners(
    workspaceId: string,
    repoId: string,
    agentIds: string[],
    skillIds: string[],
  ): Promise<string[]> {
    const a = t.projectContextAttachments;
    const conds = [];
    if (agentIds.length > 0) conds.push(inArray(a.agentId, agentIds));
    if (skillIds.length > 0) conds.push(inArray(a.skillId, skillIds));
    if (conds.length === 0) return [];
    const rows = await this.db
      .selectDistinct({ path: a.path })
      .from(a)
      .where(and(eq(a.workspaceId, workspaceId), eq(a.repoId, repoId), or(...conds)));
    return rows.map((r) => r.path);
  }

  /** Every (path, owner) attachment of the repo with the owner's name. */
  async attachedTo(workspaceId: string, repoId: string): Promise<AttachedToRow[]> {
    const a = t.projectContextAttachments;
    const [agentRows, skillRows] = await Promise.all([
      this.db
        .select({ path: a.path, id: t.agents.id, name: t.agents.name })
        .from(a)
        .innerJoin(t.agents, eq(a.agentId, t.agents.id))
        .where(and(eq(a.workspaceId, workspaceId), eq(a.repoId, repoId))),
      this.db
        .select({ path: a.path, id: t.skills.id, name: t.skills.name })
        .from(a)
        .innerJoin(t.skills, eq(a.skillId, t.skills.id))
        .where(and(eq(a.workspaceId, workspaceId), eq(a.repoId, repoId))),
    ]);
    return [
      ...agentRows.map((r) => ({ ...r, kind: 'agent' as const })),
      ...skillRows.map((r) => ({ ...r, kind: 'skill' as const })),
    ];
  }

  /** Newest queued/running job of `kind` for the repo (matched on `payload.repoId`). */
  async activeJob(workspaceId: string, repoId: string, kind: string): Promise<JobInfo | undefined> {
    const [row] = await this.db
      .select({ id: t.jobs.id, status: t.jobs.status, finishedAt: t.jobs.finishedAt })
      .from(t.jobs)
      .where(
        and(
          eq(t.jobs.workspaceId, workspaceId),
          eq(t.jobs.kind, kind),
          inArray(t.jobs.status, ['queued', 'running']),
          sql`${t.jobs.payload}->>'repoId' = ${repoId}`,
        ),
      )
      .orderBy(desc(t.jobs.scheduledAt))
      .limit(1);
    return row;
  }

  /** Newest job of `kind` for the repo in any status. */
  async latestJob(workspaceId: string, repoId: string, kind: string): Promise<JobInfo | undefined> {
    const [row] = await this.db
      .select({ id: t.jobs.id, status: t.jobs.status, finishedAt: t.jobs.finishedAt })
      .from(t.jobs)
      .where(
        and(
          eq(t.jobs.workspaceId, workspaceId),
          eq(t.jobs.kind, kind),
          sql`${t.jobs.payload}->>'repoId' = ${repoId}`,
        ),
      )
      .orderBy(desc(t.jobs.scheduledAt))
      .limit(1);
    return row;
  }

  /** The repo's last recorded clone sync, or undefined when the repo is unknown / never recorded. */
  async lastSync(workspaceId: string, repoId: string): Promise<{ at: Date; sha: string } | undefined> {
    const [row] = await this.db
      .select({ at: t.repos.lastSyncedAt, sha: t.repos.lastSyncedSha })
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row?.at && row.sha ? { at: row.at, sha: row.sha } : undefined;
  }
}
