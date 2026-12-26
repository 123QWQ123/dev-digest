import {
  pgTable,
  uuid,
  text,
  jsonb,
  timestamp,
  doublePrecision,
  boolean,
  vector,
  index,
  integer,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { now } from './_shared';
import { workspaces } from './core';
import { repos } from './repos';

// ============================================================ Knowledge / RAG

export const memory = pgTable(
  'memory',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    repoId: uuid('repo_id').references(() => repos.id, { onDelete: 'cascade' }),
    scope: text('scope', { enum: ['repo', 'global', 'team'] }).notNull(),
    kind: text('kind', {
      enum: ['decision', 'convention', 'preference', 'fact', 'learning'],
    }).notNull(),
    content: text('content').notNull(),
    embedding: vector('embedding', { dimensions: 1536 }),
    confidence: doublePrecision('confidence'),
    sources: jsonb('sources'),
    /** Lifecycle (PDF L07 p.12): a Learn record starts as `draft`; stale/revoked never reach a CI export. */
    status: text('status', { enum: ['draft', 'confirmed', 'stale', 'revoked'] })
      .notNull()
      .default('draft'),
    /** Who created the record (workspace user name). NULL on rows that predate migration 0030. */
    author: text('author'),
    /** Where the record came from; `origin_ref` points at it (a finding id for `finding`). */
    origin: text('origin', { enum: ['user_decision', 'finding', 'incident', 'adr', 'eval_case'] }),
    originRef: text('origin_ref'),
    createdAt: now(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => ({
    wsIdx: index('memory_ws_idx').on(t.workspaceId),
    // Learn is idempotent: one record per origin (NULL origins never collide).
    originUq: uniqueIndex('memory_ws_origin_uq').on(t.workspaceId, t.origin, t.originRef),
    // FK + the CI export filter (memoryForExport is repo-scoped).
    repoIdx: index('memory_repo_idx').on(t.repoId),
    // The text enums above are TypeScript-only; the DB enforces the lifecycle values too.
    statusCheck: check('memory_status_check', sql`${t.status} IN ('draft', 'confirmed', 'stale', 'revoked')`),
    originCheck: check(
      'memory_origin_check',
      sql`${t.origin} IS NULL OR ${t.origin} IN ('user_decision', 'finding', 'incident', 'adr', 'eval_case')`,
    ),
    // origin and origin_ref come as a pair, so the unique index above dedupes every record that has an origin.
    originRefCheck: check('memory_origin_ref_check', sql`(${t.origin} IS NULL) = (${t.originRef} IS NULL)`),
  }),
);

export const conventions = pgTable(
  'conventions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    repoId: uuid('repo_id').references(() => repos.id, { onDelete: 'cascade' }),
    rule: text('rule').notNull(),
    evidencePath: text('evidence_path'),
    evidenceSnippet: text('evidence_snippet'),
    // M2 Conventions Extractor: 1-based line range where the snippet was verified.
    evidenceLineStart: integer('evidence_line_start'),
    evidenceLineEnd: integer('evidence_line_end'),
    confidence: doublePrecision('confidence'),
    accepted: boolean('accepted').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  // Every query filters on (workspace_id, repo_id); the leftmost column also
  // serves the workspace_id FK (cascade deletes).
  (t) => ({ wsRepoIdx: index('conventions_ws_repo_idx').on(t.workspaceId, t.repoId) }),
);
