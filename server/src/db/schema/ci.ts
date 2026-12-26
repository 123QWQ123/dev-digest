import {
  pgTable,
  uuid,
  text,
  integer,
  bigint,
  timestamp,
  doublePrecision,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { agents } from './agents';
import { agentRuns } from './runs';
import { pullRequests } from './pulls';

export const ciInstallations = pgTable(
  'ci_installations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    agentId: uuid('agent_id')
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    repo: text('repo').notNull(),
    targetType: text('target_type', { enum: ['gha', 'circle', 'jenkins', 'cli'] }).notNull(),
    installedAt: timestamp('installed_at', { withTimezone: true }).defaultNow().notNull(),
    /** Agent version at install time (the workflow version). */
    workflowVersion: integer('workflow_version'),
    /** GitHub numeric repository id — checked against ingested run metadata. */
    githubRepoId: bigint('github_repo_id', { mode: 'number' }),
  },
  (t) => [uniqueIndex('ci_installations_agent_repo_uq').on(t.agentId, t.repo)],
);

export const ciRuns = pgTable(
  'ci_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ciInstallationId: uuid('ci_installation_id').references(() => ciInstallations.id, {
      onDelete: 'set null',
    }),
    prNumber: integer('pr_number'),
    ranAt: timestamp('ran_at', { withTimezone: true }),
    status: text('status'),
    findingsCount: integer('findings_count'),
    costUsd: doublePrecision('cost_usd'),
    githubUrl: text('github_url'),
    source: text('source'),
    /** The `agent_runs` row (source='ci') created for this run. */
    agentRunId: uuid('agent_run_id').references(() => agentRuns.id, { onDelete: 'cascade' }),
    prId: uuid('pr_id').references(() => pullRequests.id, { onDelete: 'set null' }),
    headSha: text('head_sha'),
    githubRunId: bigint('github_run_id', { mode: 'number' }),
    critical: integer('critical'),
    warning: integer('warning'),
    suggestion: integer('suggestion'),
    // Run provenance from the artifact (PDF L07 p.24); the model goes to agent_runs.model.
    manifestSha: text('manifest_sha'),
    runnerVersion: text('runner_version'),
    nodeVersion: text('node_version'),
  },
  (t) => [
    uniqueIndex('ci_runs_installation_run_uq').on(t.ciInstallationId, t.githubRunId),
    index('ci_runs_agent_run_idx').on(t.agentRunId),
  ],
);
