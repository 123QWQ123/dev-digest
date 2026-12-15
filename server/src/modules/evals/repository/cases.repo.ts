import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import type { PullRow } from '../../../db/rows.js';
import type { EvalCaseLastResult, EvalOwnerKind } from '@devdigest/shared';
import type { CaseValues, EvalOwner, FindingForCase, NewCase, StoredCase } from '../ports.js';
import { pickLastResult, rollupLastResults, type LastResultCandidate } from '../domain/last-results.js';
import { finishedChecks } from './checks.repo.js';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Reads that run on the pool or inside a caller's transaction. */
type Queryable = Db | Tx;
type CaseRow = typeof t.evalCases.$inferSelect;

function toStored(r: CaseRow): StoredCase {
  return {
    id: r.id,
    workspaceId: r.workspaceId,
    ownerKind: r.ownerKind,
    ownerId: r.ownerId,
    name: r.name,
    kind: r.kind,
    status: r.status,
    sourceFindingId: r.sourceFindingId,
    prId: r.prId,
    file: r.file,
    startLine: r.startLine,
    endLine: r.endLine,
    severity: r.severity,
    category: r.category,
    title: r.title,
    notes: r.notes,
    inputDiff: r.inputDiff,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/** Serialises every mutation of one owner's case set (same pattern as the context module). */
async function lockOwner(tx: Tx, owner: EvalOwner): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`eval:${owner.kind}:${owner.id}`}))`);
}

/** Bump the owner's dataset counter (AC-13); creates the row at 1 on first change. */
async function bumpDataset(tx: Tx, workspaceId: string, owner: EvalOwner): Promise<void> {
  await tx
    .insert(t.evalDatasets)
    .values({ ownerKind: owner.kind, ownerId: owner.id, workspaceId, version: 1 })
    .onConflictDoUpdate({
      target: [t.evalDatasets.ownerKind, t.evalDatasets.ownerId],
      set: { version: sql`${t.evalDatasets.version} + 1`, updatedAt: sql`now()` },
    });
}

// ---- lookups ---------------------------------------------------------------

export async function findingForCase(
  db: Db,
  workspaceId: string,
  findingId: string,
): Promise<FindingForCase | undefined> {
  const [row] = await db
    .select({
      findingId: t.findings.id,
      agentId: t.reviews.agentId,
      prId: t.reviews.prId,
      title: t.findings.title,
      file: t.findings.file,
      startLine: t.findings.startLine,
      endLine: t.findings.endLine,
      severity: t.findings.severity,
      category: t.findings.category,
      acceptedAt: t.findings.acceptedAt,
      dismissedAt: t.findings.dismissedAt,
    })
    .from(t.findings)
    .innerJoin(t.reviews, eq(t.findings.reviewId, t.reviews.id))
    .where(and(eq(t.findings.id, findingId), eq(t.reviews.workspaceId, workspaceId)));
  return row;
}

export async function getPrFiles(
  db: Db,
  prId: string,
): Promise<{ path: string; patch: string | null }[]> {
  return db
    .select({ path: t.prFiles.path, patch: t.prFiles.patch })
    .from(t.prFiles)
    .where(eq(t.prFiles.prId, prId));
}

export async function getPull(
  db: Db,
  workspaceId: string,
  prId: string,
): Promise<PullRow | undefined> {
  const [row] = await db
    .select()
    .from(t.pullRequests)
    .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
  return row;
}

export async function getRepo(
  db: Db,
  workspaceId: string,
  repoId: string,
): Promise<{ owner: string; name: string } | undefined> {
  const [row] = await db
    .select({ owner: t.repos.owner, name: t.repos.name })
    .from(t.repos)
    .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
  return row;
}

// ---- cases -----------------------------------------------------------------

export async function listCases(db: Queryable, workspaceId: string, owner: EvalOwner): Promise<StoredCase[]> {
  const rows = await db
    .select()
    .from(t.evalCases)
    .where(
      and(
        eq(t.evalCases.workspaceId, workspaceId),
        eq(t.evalCases.ownerKind, owner.kind),
        eq(t.evalCases.ownerId, owner.id),
      ),
    )
    .orderBy(asc(t.evalCases.createdAt), asc(t.evalCases.id));
  return rows.map(toStored);
}

export async function getCase(db: Db, workspaceId: string, id: string): Promise<StoredCase | undefined> {
  const [row] = await db
    .select()
    .from(t.evalCases)
    .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)));
  return row ? toStored(row) : undefined;
}

function insertValues(workspaceId: string, input: NewCase) {
  return {
    workspaceId,
    ownerKind: input.ownerKind,
    ownerId: input.ownerId,
    name: input.name,
    kind: input.kind,
    status: input.status,
    sourceFindingId: input.sourceFindingId ?? null,
    prId: input.prId ?? null,
    file: input.file,
    startLine: input.startLine,
    endLine: input.endLine,
    severity: input.severity ?? null,
    category: input.category ?? null,
    title: input.title ?? null,
    notes: input.notes ?? null,
    inputDiff: input.inputDiff,
  };
}

export async function createCase(
  db: Db,
  workspaceId: string,
  input: NewCase,
  bump: boolean,
): Promise<StoredCase> {
  return db.transaction(async (tx) => {
    const owner = { kind: input.ownerKind, id: input.ownerId };
    await lockOwner(tx, owner);
    const [row] = await tx.insert(t.evalCases).values(insertValues(workspaceId, input)).returning();
    if (!row) throw new Error('eval case insert returned no row');
    if (bump) await bumpDataset(tx, workspaceId, owner);
    return toStored(row);
  });
}

export async function createFromFinding(
  db: Db,
  workspaceId: string,
  input: NewCase,
  bump: boolean,
): Promise<{ case: StoredCase; created: boolean }> {
  const findingId = input.sourceFindingId;
  if (!findingId) throw new Error('createFromFinding needs a source finding');
  return db.transaction(async (tx) => {
    const owner = { kind: input.ownerKind, id: input.ownerId };
    await lockOwner(tx, owner);
    // AC-48: the partial unique index makes a second insert for one finding a no-op.
    const [row] = await tx
      .insert(t.evalCases)
      .values(insertValues(workspaceId, input))
      .onConflictDoNothing({
        target: t.evalCases.sourceFindingId,
        where: sql`${t.evalCases.sourceFindingId} IS NOT NULL`,
      })
      .returning();
    if (row) {
      if (bump) await bumpDataset(tx, workspaceId, owner);
      return { case: toStored(row), created: true };
    }
    const [existing] = await tx
      .select()
      .from(t.evalCases)
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.sourceFindingId, findingId)));
    if (!existing) throw new Error('eval case for the finding vanished inside its transaction');
    return { case: toStored(existing), created: false };
  });
}

export async function updateCase(
  db: Db,
  workspaceId: string,
  id: string,
  values: CaseValues,
  bump: boolean,
): Promise<StoredCase | undefined> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ ownerKind: t.evalCases.ownerKind, ownerId: t.evalCases.ownerId })
      .from(t.evalCases)
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)));
    if (!current) return undefined;
    await lockOwner(tx, { kind: current.ownerKind, id: current.ownerId });
    const [row] = await tx
      .update(t.evalCases)
      .set({
        ...(values.name !== undefined ? { name: values.name } : {}),
        ...(values.kind !== undefined ? { kind: values.kind } : {}),
        ...(values.status !== undefined ? { status: values.status } : {}),
        ...(values.file !== undefined ? { file: values.file } : {}),
        ...(values.startLine !== undefined ? { startLine: values.startLine } : {}),
        ...(values.endLine !== undefined ? { endLine: values.endLine } : {}),
        ...(values.notes !== undefined ? { notes: values.notes } : {}),
        updatedAt: sql`now()`,
      })
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)))
      .returning();
    if (!row) return undefined;
    if (bump) await bumpDataset(tx, workspaceId, { kind: row.ownerKind, id: row.ownerId });
    return toStored(row);
  });
}

export async function deleteCase(
  db: Db,
  workspaceId: string,
  id: string,
  bump: boolean,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ ownerKind: t.evalCases.ownerKind, ownerId: t.evalCases.ownerId })
      .from(t.evalCases)
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)));
    if (!current) return false;
    const owner = { kind: current.ownerKind, id: current.ownerId };
    await lockOwner(tx, owner);
    const rows = await tx
      .delete(t.evalCases)
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)))
      .returning({ id: t.evalCases.id });
    if (rows.length > 0 && bump) await bumpDataset(tx, workspaceId, owner);
    return rows.length > 0;
  });
}

export async function datasetVersion(db: Queryable, workspaceId: string, owner: EvalOwner): Promise<number> {
  const [row] = await db
    .select({ version: t.evalDatasets.version })
    .from(t.evalDatasets)
    .where(
      and(
        eq(t.evalDatasets.workspaceId, workspaceId),
        eq(t.evalDatasets.ownerKind, owner.kind),
        eq(t.evalDatasets.ownerId, owner.id),
      ),
    );
  return row?.version ?? 0;
}

/** Confirmed cases and dataset version from one tx holding the lock every case mutation takes. */
export async function confirmedSnapshot(
  db: Db,
  workspaceId: string,
  owner: EvalOwner,
): Promise<{ cases: StoredCase[]; datasetVersion: number }> {
  return db.transaction(async (tx) => {
    await lockOwner(tx, owner);
    const list = (await listCases(tx, workspaceId, owner)).filter((c) => c.status === 'confirmed');
    return { cases: list, datasetVersion: await datasetVersion(tx, workspaceId, owner) };
  });
}

export async function caseCounts(
  db: Db,
  workspaceId: string,
  kind: EvalOwnerKind,
): Promise<Map<string, { total: number; confirmed: number }>> {
  const rows = await db
    .select({
      ownerId: t.evalCases.ownerId,
      total: count(),
      confirmed: sql<number>`count(*) filter (where ${t.evalCases.status} = 'confirmed')`,
    })
    .from(t.evalCases)
    .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.ownerKind, kind)))
    .groupBy(t.evalCases.ownerId);
  return new Map(
    rows.map((r) => [r.ownerId, { total: Number(r.total), confirmed: Number(r.confirmed) }]),
  );
}

/**
 * What each case shows as its last result: the newer of its result in the agent's latest done run
 * and its latest finished single-case check (S6/AC-52; rules: `domain/last-results.ts`).
 */
export async function lastResults(
  db: Db,
  workspaceId: string,
  owner: EvalOwner,
): Promise<Map<string, EvalCaseLastResult>> {
  const list = await listCases(db, workspaceId, owner);
  const fromRuns = await runResults(db, workspaceId, owner);
  const fromChecks = await finishedChecks(
    db,
    workspaceId,
    list.map((c) => c.id),
  );
  const out = new Map<string, EvalCaseLastResult>();
  for (const c of list) {
    const picked = pickLastResult(fromRuns.get(c.id) ?? null, fromChecks.get(c.id) ?? null, c.updatedAt);
    if (picked) out.set(c.id, picked);
  }
  return out;
}

/** Per-case rollup of the owner's latest done run, each tagged with that run's start time. */
async function runResults(
  db: Db,
  workspaceId: string,
  owner: EvalOwner,
): Promise<Map<string, LastResultCandidate>> {
  const [run] = await db
    .select({ id: t.evalRuns.id, startedAt: t.evalRuns.startedAt })
    .from(t.evalRuns)
    .where(
      and(
        eq(t.evalRuns.workspaceId, workspaceId),
        owner.kind === 'skill' ? eq(t.evalRuns.skillId, owner.id) : eq(t.evalRuns.agentId, owner.id),
        eq(t.evalRuns.status, 'done'),
      ),
    )
    .orderBy(desc(t.evalRuns.startedAt), desc(t.evalRuns.id))
    .limit(1);
  if (!run) return new Map();
  const rows = await db
    .select()
    .from(t.evalRunResults)
    .where(eq(t.evalRunResults.runId, run.id));
  const rolled = rollupLastResults(
    run.id,
    rows.map((r) => ({
      caseId: r.caseId,
      trial: r.trial,
      pass: r.pass,
      found: r.found,
      violated: r.violated,
      gotFindings: Array.isArray(r.actualFindings) ? r.actualFindings.length : 0,
      noRepoContext: r.noRepoContext,
      error: r.error,
    })),
    new Set(), // the "edited after it started" rule is applied by pickLastResult
    run.startedAt,
  );
  return new Map([...rolled].map(([id, result]) => [id, { result, startedAt: run.startedAt }]));
}
