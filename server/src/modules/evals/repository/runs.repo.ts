import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import { EvalCaseKind, EvalConfigSnapshot, Finding, Provider } from '@devdigest/shared';
import type {
  EvalCaseResult,
  EvalMetrics,
  EvalRunDetail,
  EvalRunSummary,
} from '@devdigest/shared';
import { MSG_SERVER_RESTARTED } from '../constants.js';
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
    provider: Provider.safeParse(r.provider).data ?? null,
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

/** What the model returned for one trial (jsonb), parsed before it reaches the API. */
const StoredFindings = z.array(Finding);

/** The frozen case list a run stores (jsonb): parsed, never trusted as-is. */
export const SnapshotCases = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    kind: EvalCaseKind,
    file: z.string(),
    start_line: z.number().int(),
    end_line: z.number().int(),
    pr_id: z.string().nullable(),
    diff: z.string(),
  }),
) satisfies z.ZodType<SnapshotCaseFull[]>;

/** Trial means are stored as-is (double precision), never rounded. */
export function metricsToColumns(m: EvalMetrics) {
  return {
    recall: m.recall,
    precision: m.precision,
    groundingPassRate: m.grounding_pass_rate,
    tracesPassed: m.traces_passed,
    tracesTotal: m.traces_total,
    unlabeled: m.unlabeled,
    invalidCitations: m.invalid_citations,
  };
}

/** Shorten a provider message to something safe to show (no stack, bounded). */
export function readableReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const firstLine = raw.split('\n')[0] ?? raw;
  return firstLine.length > 300 ? `${firstLine.slice(0, 297)}...` : firstLine;
}

export async function getExecutionRun(db: Db, runId: string): Promise<ExecutionRun | undefined> {
  const [r] = await db.select().from(t.evalRuns).where(eq(t.evalRuns.id, runId));
  if (!r || !r.configSnapshot) return undefined;
  // A malformed snapshot must not reach the model: the executor fails the run instead.
  const config = EvalConfigSnapshot.safeParse(r.configSnapshot);
  const cases = SnapshotCases.safeParse(r.casesSnapshot ?? []);
  if (!config.success || !cases.success) throw new Error('eval run snapshot is malformed');
  return {
    id: r.id,
    workspaceId: r.workspaceId,
    agentId: r.agentId,
    status: r.status,
    trials: r.trials,
    config: config.data,
    cases: cases.data,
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
  // Read-only view: a snapshot that fails its schema shows the results as "(deleted case)" instead of crashing.
  const snapshot = SnapshotCases.safeParse(row.run.casesSnapshot ?? []).data ?? [];
  const cases = new Map(snapshot.map((c) => [c.id, c]));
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
      actual_findings: StoredFindings.safeParse(r.actualFindings ?? []).data ?? [],
      no_repo_context: r.noRepoContext,
      error: r.error,
    };
  });
  return {
    ...toSummary(row.run, row.agentName),
    // A snapshot that fails its schema is shown as "no config" (Compare/Promote then refuse it).
    config: EvalConfigSnapshot.safeParse(row.run.configSnapshot).data ?? null,
    results,
  };
}
