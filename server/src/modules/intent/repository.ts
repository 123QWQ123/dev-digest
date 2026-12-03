import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { PullRow, RepoRow } from '../../db/rows.js';
import type { IntentConfidence, IntentSource } from '@devdigest/shared';

export type { PullRow, RepoRow };

/** A stored intent mapped off the row (no `$inferSelect` crosses the service boundary). */
export interface StoredIntent {
  prId: string;
  summary: string;
  inScope: string[];
  outOfScope: string[];
  headSha: string;
  derivedAt: Date;
  confidence: IntentConfidence;
  sources: IntentSource[];
  promptTokens: Record<string, number>;
  provider: string;
  model: string;
}

export interface IntentValues {
  summary: string;
  inScope: string[];
  outOfScope: string[];
  headSha: string;
  confidence: IntentConfidence;
  sources: IntentSource[];
  promptTokens: Record<string, number>;
  provider: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  /** This derivation's cost; null = unknown. */
  costUsd: number | null;
}

type IntentRow = typeof t.prIntent.$inferSelect;

function toStored(row: IntentRow): StoredIntent {
  return {
    prId: row.prId,
    summary: row.intent,
    inScope: row.inScope,
    outOfScope: row.outOfScope,
    headSha: row.headSha,
    derivedAt: row.derivedAt,
    confidence: row.confidence,
    sources: row.sources,
    promptTokens: row.promptTokens,
    provider: row.provider,
    model: row.model,
  };
}

/**
 * Data access for the intent module. Every PR lookup is workspace-scoped; the
 * intent row itself is addressed by pr_id only AFTER the PR was resolved in the
 * caller's workspace.
 */
export class IntentRepository {
  constructor(private db: Db) {}

  async getPull(workspaceId: string, prId: string): Promise<PullRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  async getRepo(workspaceId: string, repoId: string): Promise<RepoRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row;
  }

  async listCommitMessages(prId: string): Promise<string[]> {
    const rows = await this.db
      .select({ message: t.prCommits.message })
      .from(t.prCommits)
      .where(eq(t.prCommits.prId, prId))
      .orderBy(asc(t.prCommits.committedAt));
    return rows.map((r) => r.message);
  }

  /** Persisted file patches — the diff loader's fallback when git cannot produce a diff. */
  getPrFiles(prId: string): Promise<{ path: string; patch: string | null }[]> {
    return this.db
      .select({ path: t.prFiles.path, patch: t.prFiles.patch })
      .from(t.prFiles)
      .where(eq(t.prFiles.prId, prId));
  }

  async getIntent(prId: string): Promise<StoredIntent | undefined> {
    const [row] = await this.db.select().from(t.prIntent).where(eq(t.prIntent.prId, prId));
    return row ? toStored(row) : undefined;
  }

  /**
   * Single-statement upsert. `cost_usd_total` accumulates the KNOWN cost of every
   * derivation inside the same statement (no read-modify-write race); an unknown
   * (NULL) cost never changes the total and never turns it into 0.
   */
  async upsertIntent(prId: string, v: IntentValues): Promise<StoredIntent> {
    const base = {
      intent: v.summary,
      inScope: v.inScope,
      outOfScope: v.outOfScope,
      headSha: v.headSha,
      derivedAt: new Date(),
      confidence: v.confidence,
      sources: v.sources,
      promptTokens: v.promptTokens,
      provider: v.provider,
      model: v.model,
      tokensIn: v.tokensIn,
      tokensOut: v.tokensOut,
      costUsd: v.costUsd,
    };
    const [row] = await this.db
      .insert(t.prIntent)
      .values({ prId, ...base, costUsdTotal: v.costUsd })
      .onConflictDoUpdate({
        target: t.prIntent.prId,
        set:
          v.costUsd == null
            ? base
            : {
                ...base,
                costUsdTotal: sql`COALESCE(${t.prIntent.costUsdTotal}, 0) + ${v.costUsd}::double precision`,
              },
      })
      .returning();
    return toStored(row!);
  }
}
