import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import type {
  EvalCaseResult,
  EvalConfigSnapshot,
  EvalRunDetail,
  EvalRunSummary,
  Finding,
} from '@devdigest/shared';
import { MSG_SERVER_RESTARTED } from '../constants.js';
import { metricsToColumns } from '../helpers.js';
import {
  RunInProgressError,
  type CompleteRunInput,
  type CreateRunInput,
  type ExecutionRun,
  type SnapshotCaseFull,
} from '../ports.js';

type RunRow = typeof t.evalRuns.$inferSelect;

function toSummary(r: RunRow, agentName: string | null): EvalRunSummary {
  return {
    id: r.id,
    agent_id: r.agentId,
    agent_name: agentName,
    status: r.status,
    error: r.error,
    trials: r.trials,
    agent_version: r.agentVersion,
    model: r.model,
    provider: r.provider,
    dataset_version: r.datasetVersion,
    dataset_hash: r.datasetHash,
    metrics:
      r.status === 'done'
        ? {
            recall: r.recall,
            precision: r.precision,
            grounding_pass_rate: r.groundingPassRate,
            traces_passed: r.tracesPassed ?? 0,
            traces_total: r.tracesTotal ?? 0,
            unlabeled: r.unlabeled ?? 0,
            invalid_citations: r.invalidCitations ?? 0,
          }
        : null,
    cost_usd: r.costUsd,
    started_at: r.startedAt.toISOString(),
    finished_at: r.finishedAt?.toISOString() ?? null,
  };
}

/** Postgres unique violation, however the driver wraps it. */
function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}

const withAgentName = (db: Db) =>
  db
    .select({ run: t.evalRuns, agentName: t.agents.name })
    .from(t.evalRuns)
    .leftJoin(t.agents, eq(t.evalRuns.agentId, t.agents.id));

export async function createRunning(
  db: Db,
  workspaceId: string,
  input: CreateRunInput,
): Promise<string> {
  try {
    const [row] = await db
      .insert(t.evalRuns)
      .values({
        workspaceId,
        agentId: input.agentId,
        status: 'running',
        trials: input.trials,
        agentVersion: input.agentVersion,
        configSnapshot: input.config,
        casesSnapshot: input.cases,
        model: input.config.model,
        provider: input.config.provider,
        datasetVersion: input.datasetVersion,
        datasetHash: input.datasetHash,
      })
      .returning({ id: t.evalRuns.id });
    if (!row) throw new Error('eval run insert returned no row');
    return row.id;
  } catch (err) {
    // AC-19: the partial unique index (one running run per agent) is the race-free guard.
    if (isUniqueViolation(err)) throw new RunInProgressError();
    throw err;
  }
}

export async function getExecutionRun(db: Db, runId: string): Promise<ExecutionRun | undefined> {
  const [r] = await db.select().from(t.evalRuns).where(eq(t.evalRuns.id, runId));
  if (!r || !r.configSnapshot) return undefined;
  return {
    id: r.id,
    workspaceId: r.workspaceId,
    agentId: r.agentId,
    status: r.status,
    trials: r.trials,
    config: r.configSnapshot as EvalConfigSnapshot,
    cases: (r.casesSnapshot ?? []) as SnapshotCaseFull[],
  };
}

export async function agentIdOfRun(db: Db, runId: string): Promise<string | null> {
  const [r] = await db
    .select({ agentId: t.evalRuns.agentId })
    .from(t.evalRuns)
    .where(eq(t.evalRuns.id, runId));
  return r?.agentId ?? null;
}

export async function completeRun(db: Db, runId: string, input: CompleteRunInput): Promise<void> {
  await db.transaction(async (tx) => {
    const done = await tx
      .update(t.evalRuns)
      .set({
        status: 'done',
        error: null,
        ...metricsToColumns(input.metrics),
        costUsd: input.costUsd,
        finishedAt: sql`now()`,
      })
      .where(and(eq(t.evalRuns.id, runId), eq(t.evalRuns.status, 'running')))
      .returning({ id: t.evalRuns.id });
    if (done.length === 0) return;
    if (input.results.length > 0) {
      await tx.insert(t.evalRunResults).values(
        input.results.map((r) => ({
          runId,
          caseId: r.caseId,
          trial: r.trial,
          pass: r.pass,
          found: r.found,
          violated: r.violated,
          actualFindings: r.actualFindings,
          dropped: r.dropped,
          noRepoContext: r.noRepoContext,
          error: r.error,
        })),
      );
    }
  });
}

export async function failRun(db: Db, runId: string, error: string): Promise<void> {
  await db
    .update(t.evalRuns)
    .set({ status: 'failed', error, finishedAt: sql`now()` })
    .where(and(eq(t.evalRuns.id, runId), eq(t.evalRuns.status, 'running')));
}

/** Boot sweep: a run left `running` by a dead process can never finish. */
export async function failOrphanedRuns(db: Db): Promise<number> {
  const rows = await db
    .update(t.evalRuns)
    .set({ status: 'failed', error: MSG_SERVER_RESTARTED, finishedAt: sql`now()` })
    .where(eq(t.evalRuns.status, 'running'))
    .returning({ id: t.evalRuns.id });
  return rows.length;
}

export async function listRuns(
  db: Db,
  workspaceId: string,
  agentId: string,
  limit: number,
): Promise<EvalRunSummary[]> {
  const rows = await withAgentName(db)
    .where(and(eq(t.evalRuns.workspaceId, workspaceId), eq(t.evalRuns.agentId, agentId)))
    .orderBy(desc(t.evalRuns.startedAt), desc(t.evalRuns.id))
    .limit(limit);
  return rows.map((r) => toSummary(r.run, r.agentName));
}

export async function recentRuns(db: Db, workspaceId: string, limit: number): Promise<EvalRunSummary[]> {
  const rows = await withAgentName(db)
    .where(eq(t.evalRuns.workspaceId, workspaceId))
    .orderBy(desc(t.evalRuns.startedAt), desc(t.evalRuns.id))
    .limit(limit);
  return rows.map((r) => toSummary(r.run, r.agentName));
}

export async function latestDonePerAgent(
  db: Db,
  workspaceId: string,
): Promise<Map<string, EvalRunSummary>> {
  const rows = await db
    .selectDistinctOn([t.evalRuns.agentId], { run: t.evalRuns, agentName: t.agents.name })
    .from(t.evalRuns)
    .leftJoin(t.agents, eq(t.evalRuns.agentId, t.agents.id))
    .where(and(eq(t.evalRuns.workspaceId, workspaceId), eq(t.evalRuns.status, 'done')))
    .orderBy(t.evalRuns.agentId, desc(t.evalRuns.startedAt), desc(t.evalRuns.id));
  const out = new Map<string, EvalRunSummary>();
  for (const r of rows) if (r.run.agentId) out.set(r.run.agentId, toSummary(r.run, r.agentName));
  return out;
}

export async function getRunDetail(
  db: Db,
  workspaceId: string,
  runId: string,
): Promise<EvalRunDetail | undefined> {
  const [row] = await withAgentName(db).where(
    and(eq(t.evalRuns.workspaceId, workspaceId), eq(t.evalRuns.id, runId)),
  );
  if (!row) return undefined;
  const cases = new Map(((row.run.casesSnapshot ?? []) as SnapshotCaseFull[]).map((c) => [c.id, c]));
  const resultRows = await db
    .select()
    .from(t.evalRunResults)
    .where(eq(t.evalRunResults.runId, runId))
    .orderBy(t.evalRunResults.trial);
  const results: EvalCaseResult[] = resultRows.map((r) => {
    const c = cases.get(r.caseId);
    return {
      case_id: r.caseId,
      case_name: c?.name ?? '(deleted case)',
      kind: c?.kind ?? 'must_find',
      file: c?.file ?? '',
      start_line: c?.start_line ?? 0,
      end_line: c?.end_line ?? 0,
      trial: r.trial,
      pass: r.pass,
      found: r.found,
      violated: r.violated,
      actual_findings: (r.actualFindings ?? []) as Finding[],
      no_repo_context: r.noRepoContext,
      error: r.error,
    };
  });
  return {
    ...toSummary(row.run, row.agentName),
    config: (row.run.configSnapshot ?? null) as EvalConfigSnapshot | null,
    results,
  };
}
