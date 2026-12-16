import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import type { FindingRow } from '../../../db/rows.js';

export type ReviewRow = typeof t.reviews.$inferSelect;

/** Header of a multi-agent run (joined with its PR). */
export interface MultiRunHeader {
  id: string;
  prId: string;
  ranAt: Date;
  prNumber: number;
  prTitle: string;
}

/** One agent run of a multi-agent run. `agentName` falls back to the agent row, then '—'. */
export interface MultiRunRunRow {
  runId: string;
  agentId: string | null;
  agentName: string;
  provider: string | null;
  model: string | null;
  status: string | null;
  error: string | null;
  durationMs: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
  costUsd: number | null;
}

export async function createMultiRun(
  db: Db,
  values: { workspaceId: string; prId: string },
): Promise<string> {
  const [row] = await db
    .insert(t.multiAgentRuns)
    .values({ workspaceId: values.workspaceId, prId: values.prId })
    .returning({ id: t.multiAgentRuns.id });
  return row!.id;
}

/** Workspace-scoped: a multi-run of another workspace is `undefined`. */
export async function getMultiRun(
  db: Db,
  workspaceId: string,
  id: string,
): Promise<MultiRunHeader | undefined> {
  const [row] = await db
    .select({
      id: t.multiAgentRuns.id,
      prId: t.multiAgentRuns.prId,
      ranAt: t.multiAgentRuns.ranAt,
      prNumber: t.pullRequests.number,
      prTitle: t.pullRequests.title,
    })
    .from(t.multiAgentRuns)
    .innerJoin(t.pullRequests, eq(t.pullRequests.id, t.multiAgentRuns.prId))
    .where(and(eq(t.multiAgentRuns.id, id), eq(t.multiAgentRuns.workspaceId, workspaceId)));
  return row;
}

/** Newest multi-run of the workspace (optionally of one PR); null when none. */
export async function latestMultiRunId(
  db: Db,
  workspaceId: string,
  prId?: string,
): Promise<string | null> {
  const [row] = await db
    .select({ id: t.multiAgentRuns.id })
    .from(t.multiAgentRuns)
    .where(
      and(
        eq(t.multiAgentRuns.workspaceId, workspaceId),
        prId ? eq(t.multiAgentRuns.prId, prId) : undefined,
      ),
    )
    .orderBy(desc(t.multiAgentRuns.ranAt))
    .limit(1);
  return row?.id ?? null;
}

/** Runs of one multi-run (the caller already resolved it workspace-scoped). */
export async function runsOfMultiRun(db: Db, multiRunId: string): Promise<MultiRunRunRow[]> {
  const rows = await db
    .select({ run: t.agentRuns, currentAgentName: t.agents.name })
    .from(t.agentRuns)
    .leftJoin(t.agents, eq(t.agents.id, t.agentRuns.agentId))
    .where(eq(t.agentRuns.multiRunId, multiRunId))
    .orderBy(asc(t.agentRuns.ranAt), asc(t.agentRuns.id));
  return rows.map(({ run, currentAgentName }) => ({
    runId: run.id,
    agentId: run.agentId,
    agentName: run.agentName ?? currentAgentName ?? '—',
    provider: run.provider,
    model: run.model,
    status: run.status,
    error: run.error,
    durationMs: run.durationMs,
    tokensIn: run.tokensIn,
    tokensOut: run.tokensOut,
    costUsd: run.costUsd,
  }));
}

/** `kind='review'` reviews of the given runs, each with its findings. */
export async function reviewsOfRuns(
  db: Db,
  runIds: string[],
): Promise<{ review: ReviewRow; findings: FindingRow[] }[]> {
  if (runIds.length === 0) return [];
  const reviews = await db
    .select()
    .from(t.reviews)
    .where(and(eq(t.reviews.kind, 'review'), inArray(t.reviews.runId, runIds)));
  if (reviews.length === 0) return [];
  const findings = await db
    .select()
    .from(t.findings)
    .where(inArray(t.findings.reviewId, reviews.map((r) => r.id)));
  return reviews.map((review) => ({
    review,
    findings: findings.filter((f) => f.reviewId === review.id),
  }));
}
