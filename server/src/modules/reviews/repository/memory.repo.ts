import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import { LEARNED_RECORD, type LearnSources } from '../domain/learn.js';

export type MemoryRow = typeof t.memory.$inferSelect;

/** What Learn stores for one finding; the policy fields come from LEARNED_RECORD (domain). */
export interface LearnedMemoryInput {
  scope: typeof LEARNED_RECORD.scope;
  kind: typeof LEARNED_RECORD.kind;
  status: typeof LEARNED_RECORD.status;
  origin: typeof LEARNED_RECORD.origin;
  workspaceId: string;
  repoId: string;
  findingId: string;
  content: string;
  author: string | null;
  sources: LearnSources;
}

/** The record Learn created from a finding, if any (workspace-scoped). */
export async function memoryForFinding(
  db: Db,
  workspaceId: string,
  findingId: string,
): Promise<MemoryRow | undefined> {
  const [row] = await db
    .select()
    .from(t.memory)
    .where(
      and(
        eq(t.memory.workspaceId, workspaceId),
        eq(t.memory.origin, LEARNED_RECORD.origin),
        eq(t.memory.originRef, findingId),
      ),
    );
  return row;
}

/** finding id → memory id for the given findings that were learned. */
export async function learnedFindings(
  db: Db,
  workspaceId: string,
  findingIds: string[],
): Promise<Map<string, string>> {
  if (findingIds.length === 0) return new Map();
  const rows = await db
    .select({ id: t.memory.id, ref: t.memory.originRef })
    .from(t.memory)
    .where(
      and(
        eq(t.memory.workspaceId, workspaceId),
        eq(t.memory.origin, LEARNED_RECORD.origin),
        inArray(t.memory.originRef, findingIds),
      ),
    );
  // origin_ref IN (findingIds) excludes NULL refs; flatMap narrows the type without an assertion.
  return new Map(rows.flatMap((r) => (r.ref === null ? [] : [[r.ref, r.id] as const])));
}

/** Insert a Learn record; undefined when one for the same finding already exists (unique index). */
export async function insertLearned(
  db: Db,
  values: LearnedMemoryInput,
): Promise<MemoryRow | undefined> {
  const [row] = await db
    .insert(t.memory)
    .values({
      workspaceId: values.workspaceId,
      repoId: values.repoId,
      scope: values.scope,
      kind: values.kind,
      status: values.status,
      content: values.content,
      author: values.author,
      origin: values.origin,
      originRef: values.findingId,
      sources: values.sources,
    })
    .onConflictDoNothing({
      target: [t.memory.workspaceId, t.memory.origin, t.memory.originRef],
    })
    .returning();
  return row;
}

/** Display name of a workspace user (the record's author). */
export async function userName(db: Db, userId: string): Promise<string | null> {
  const [row] = await db.select({ name: t.users.name }).from(t.users).where(eq(t.users.id, userId));
  return row?.name ?? null;
}
