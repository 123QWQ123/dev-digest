import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import { EvalConfigSnapshot } from '@devdigest/shared';
import { MSG_SERVER_RESTARTED } from '../constants.js';
import { lastResultOfCheck, type FinishedCheck } from '../domain/case-check.js';
import type { LastResultCandidate } from '../domain/last-results.js';
import {
  CaseCheckInProgressError,
  type CompleteCheckInput,
  type CreateCheckInput,
  type ExecutionCheck,
} from '../ports.js';
import { SnapshotCases } from './runs.repo.js';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Postgres unique violation, however the driver wraps it. */
function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}

export async function createCheck(db: Db, workspaceId: string, input: CreateCheckInput): Promise<string> {
  try {
    const [row] = await db
      .insert(t.evalCaseChecks)
      .values({
        workspaceId,
        caseId: input.caseId,
        agentId: input.agentId,
        status: 'running',
        configSnapshot: input.config,
        caseSnapshot: input.case,
      })
      .returning({ id: t.evalCaseChecks.id });
    if (!row) throw new Error('eval case check insert returned no row');
    return row.id;
  } catch (err) {
    // S6/AC-55: the partial unique index (one running check per case) is the race-free guard.
    if (isUniqueViolation(err)) throw new CaseCheckInProgressError();
    throw err;
  }
}

export async function getExecutionCheck(db: Db, checkId: string): Promise<ExecutionCheck | undefined> {
  const [r] = await db.select().from(t.evalCaseChecks).where(eq(t.evalCaseChecks.id, checkId));
  if (!r) return undefined;
  // A malformed snapshot must not reach the model: the executor fails the check instead.
  const config = EvalConfigSnapshot.safeParse(r.configSnapshot);
  const snapshotCase = SnapshotCases.element.safeParse(r.caseSnapshot);
  if (!config.success || !snapshotCase.success) throw new Error('eval case check snapshot is malformed');
  return {
    id: r.id,
    workspaceId: r.workspaceId,
    caseId: r.caseId,
    agentId: r.agentId,
    status: r.status,
    config: config.data,
    case: snapshotCase.data,
  };
}

export async function checkAgentAlive(db: Db, checkId: string): Promise<boolean> {
  const [r] = await db
    .select({ agentId: t.evalCaseChecks.agentId })
    .from(t.evalCaseChecks)
    .where(eq(t.evalCaseChecks.id, checkId));
  return (r?.agentId ?? null) !== null;
}

/** A case keeps at most one finished check: drop the older ones once a newer one is stored. */
async function pruneOlder(tx: Tx, caseId: string, keepId: string): Promise<void> {
  await tx
    .delete(t.evalCaseChecks)
    .where(
      and(
        eq(t.evalCaseChecks.caseId, caseId),
        ne(t.evalCaseChecks.id, keepId),
        ne(t.evalCaseChecks.status, 'running'),
      ),
    );
}

/** Terminal write goes last; a deleted case already cascaded the row away, so the update matches nothing. */
export async function completeCheck(db: Db, checkId: string, input: CompleteCheckInput): Promise<void> {
  await db.transaction(async (tx) => {
    const [done] = await tx
      .update(t.evalCaseChecks)
      .set({
        status: 'done',
        error: null,
        pass: input.pass,
        found: input.found,
        violated: input.violated,
        gotFindings: input.gotFindings,
        actualFindings: input.actualFindings,
        dropped: input.dropped,
        noRepoContext: input.noRepoContext,
        costUsd: input.costUsd,
        durationMs: input.durationMs,
        finishedAt: sql`now()`,
      })
      .where(and(eq(t.evalCaseChecks.id, checkId), eq(t.evalCaseChecks.status, 'running')))
      .returning({ caseId: t.evalCaseChecks.caseId });
    if (done) await pruneOlder(tx, done.caseId, checkId);
  });
}

export async function failCheck(db: Db, checkId: string, error: string, durationMs: number | null): Promise<void> {
  await db.transaction(async (tx) => {
    const [failed] = await tx
      .update(t.evalCaseChecks)
      .set({ status: 'failed', error, durationMs, finishedAt: sql`now()` })
      .where(and(eq(t.evalCaseChecks.id, checkId), eq(t.evalCaseChecks.status, 'running')))
      .returning({ caseId: t.evalCaseChecks.caseId });
    if (failed) await pruneOlder(tx, failed.caseId, checkId);
  });
}

/** Boot sweep: a check left `running` by a dead process can never finish. */
export async function failOrphanedChecks(db: Db): Promise<number> {
  const rows = await db
    .update(t.evalCaseChecks)
    .set({ status: 'failed', error: MSG_SERVER_RESTARTED, finishedAt: sql`now()` })
    .where(eq(t.evalCaseChecks.status, 'running'))
    .returning({ id: t.evalCaseChecks.id });
  return rows.length;
}

export async function runningCheckCaseIds(db: Db, workspaceId: string, caseIds: string[]): Promise<Set<string>> {
  if (caseIds.length === 0) return new Set();
  const rows = await db
    .select({ caseId: t.evalCaseChecks.caseId })
    .from(t.evalCaseChecks)
    .where(
      and(
        eq(t.evalCaseChecks.workspaceId, workspaceId),
        eq(t.evalCaseChecks.status, 'running'),
        inArray(t.evalCaseChecks.caseId, caseIds),
      ),
    );
  return new Set(rows.map((r) => r.caseId));
}

/** The latest finished check of each of these cases, in the case's last-result shape. */
export async function finishedChecks(
  db: Db,
  workspaceId: string,
  caseIds: string[],
): Promise<Map<string, LastResultCandidate>> {
  const out = new Map<string, LastResultCandidate>();
  if (caseIds.length === 0) return out;
  const rows = await db
    .select()
    .from(t.evalCaseChecks)
    .where(
      and(
        eq(t.evalCaseChecks.workspaceId, workspaceId),
        ne(t.evalCaseChecks.status, 'running'),
        inArray(t.evalCaseChecks.caseId, caseIds),
      ),
    )
    .orderBy(desc(t.evalCaseChecks.startedAt), desc(t.evalCaseChecks.id));
  for (const r of rows) {
    if (out.has(r.caseId)) continue; // newest first
    const check: FinishedCheck = {
      status: r.status === 'failed' ? 'failed' : 'done',
      startedAt: r.startedAt,
      pass: r.pass,
      found: r.found,
      violated: r.violated,
      gotFindings: r.gotFindings,
      noRepoContext: r.noRepoContext,
      error: r.error,
      costUsd: r.costUsd,
      durationMs: r.durationMs,
    };
    out.set(r.caseId, { result: lastResultOfCheck(check), startedAt: r.startedAt });
  }
  return out;
}
