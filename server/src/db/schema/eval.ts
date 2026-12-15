import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
  doublePrecision,
  primaryKey,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { workspaces } from './core';
import { pullRequests } from './pulls';
import { findings } from './reviews';
import { agents } from './agents';
import { skills } from './skills';

// ============================================================ Eval / Conformance / Compose

export const evalCases = pgTable(
  'eval_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerKind: text('owner_kind', { enum: ['skill', 'agent'] }).notNull(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    /** Frozen diff snapshot the case is evaluated against. */
    inputDiff: text('input_diff').notNull(),
    inputFiles: jsonb('input_files'),
    inputMeta: jsonb('input_meta'),
    expectedOutput: jsonb('expected_output'),
    notes: text('notes'),
    kind: text('kind', { enum: ['must_find', 'must_not_flag'] }).notNull(),
    status: text('status', { enum: ['draft', 'confirmed'] }).notNull(),
    sourceFindingId: uuid('source_finding_id').references(() => findings.id, {
      onDelete: 'set null',
    }),
    prId: uuid('pr_id').references(() => pullRequests.id, { onDelete: 'set null' }),
    file: text('file').notNull(),
    startLine: integer('start_line').notNull(),
    endLine: integer('end_line').notNull(),
    severity: text('severity'),
    category: text('category'),
    title: text('title'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('eval_cases_owner_idx').on(t.ownerKind, t.ownerId),
    index('eval_cases_pr_idx').on(t.prId),
    index('eval_cases_workspace_idx').on(t.workspaceId),
    check('eval_cases_owner_kind_check', sql`${t.ownerKind} IN ('skill', 'agent')`),
    check('eval_cases_kind_check', sql`${t.kind} IN ('must_find', 'must_not_flag')`),
    check('eval_cases_status_check', sql`${t.status} IN ('draft', 'confirmed')`),
    // AC-48: one case per source finding, race-free.
    uniqueIndex('eval_cases_source_finding_uq')
      .on(t.sourceFindingId)
      .where(sql`${t.sourceFindingId} IS NOT NULL`),
  ],
);

export const evalRuns = pgTable(
  'eval_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** `agent`: an agent's run (agent_id set); `skill`: a skill run inside a host agent (agent_id stays NULL). */
    ownerKind: text('owner_kind', { enum: ['agent', 'skill'] }).notNull().default('agent'),
    agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'set null' }),
    /** Skill runs: the skill under test and the version frozen at start (NULL once the skill is deleted). */
    skillId: uuid('skill_id').references(() => skills.id, { onDelete: 'set null' }),
    skillVersion: integer('skill_version'),
    /** Skill runs: the host agent the skill ran in, and its name / version frozen at start. */
    hostAgentId: uuid('host_agent_id').references(() => agents.id, { onDelete: 'set null' }),
    hostAgentName: text('host_agent_name'),
    hostAgentVersion: integer('host_agent_version'),
    status: text('status', { enum: ['running', 'done', 'failed'] }).notNull(),
    error: text('error'),
    trials: integer('trials').notNull().default(1),
    agentVersion: integer('agent_version'),
    configSnapshot: jsonb('config_snapshot'),
    casesSnapshot: jsonb('cases_snapshot'),
    model: text('model'),
    provider: text('provider'),
    datasetVersion: integer('dataset_version').notNull().default(0),
    datasetHash: text('dataset_hash'),
    recall: doublePrecision('recall'),
    precision: doublePrecision('precision'),
    groundingPassRate: doublePrecision('grounding_pass_rate'),
    tracesPassed: doublePrecision('traces_passed'),
    tracesTotal: integer('traces_total'),
    unlabeled: doublePrecision('unlabeled'),
    invalidCitations: doublePrecision('invalid_citations'),
    costUsd: doublePrecision('cost_usd'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [
    // AC-19: at most one running run per agent, race-free.
    uniqueIndex('eval_runs_one_running_uq')
      .on(t.agentId)
      .where(sql`${t.status} = 'running'`),
    // S7/AC-11: at most one running run per skill, race-free (independent of the per-agent index).
    uniqueIndex('eval_runs_one_running_skill_uq')
      .on(t.skillId)
      .where(sql`${t.status} = 'running'`),
    index('eval_runs_skill_started_idx').on(t.skillId, t.startedAt.desc(), t.id.desc()),
    index('eval_runs_host_agent_idx').on(t.hostAgentId),
    check('eval_runs_owner_kind_check', sql`${t.ownerKind} IN ('agent', 'skill')`),
    index('eval_runs_agent_started_idx').on(t.agentId, t.startedAt.desc(), t.id.desc()),
    index('eval_runs_workspace_started_idx').on(t.workspaceId, t.startedAt.desc()),
    check('eval_runs_status_check', sql`${t.status} IN ('running', 'done', 'failed')`),
  ],
);

/**
 * Single-case runs ("case checks", SPEC-06 section G): not eval runs (D9). One row per check;
 * on completion the older finished checks of the case are deleted, so a case has at most one
 * finished and one running check. Deleting the case deletes its checks (a late result is dropped).
 */
export const evalCaseChecks = pgTable(
  'eval_case_checks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    caseId: uuid('case_id')
      .notNull()
      .references(() => evalCases.id, { onDelete: 'cascade' }),
    /** The agent whose config was frozen (the host agent for a skill case); null once deleted. */
    agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['running', 'done', 'failed'] }).notNull(),
    configSnapshot: jsonb('config_snapshot').notNull(),
    caseSnapshot: jsonb('case_snapshot').notNull(),
    pass: boolean('pass'),
    found: boolean('found'),
    violated: boolean('violated'),
    gotFindings: integer('got_findings'),
    actualFindings: jsonb('actual_findings'),
    dropped: jsonb('dropped'),
    noRepoContext: boolean('no_repo_context').notNull().default(false),
    /** A fixed sentence only — never provider text. */
    error: text('error'),
    costUsd: doublePrecision('cost_usd'),
    durationMs: integer('duration_ms'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [
    // S6/AC-55: at most one running check per case, race-free (independent of eval_runs_one_running_uq).
    uniqueIndex('eval_case_checks_one_running_uq')
      .on(t.caseId)
      .where(sql`${t.status} = 'running'`),
    index('eval_case_checks_case_started_idx').on(t.caseId, t.startedAt.desc()),
    index('eval_case_checks_agent_idx').on(t.agentId),
    index('eval_case_checks_workspace_idx').on(t.workspaceId),
    check('eval_case_checks_status_check', sql`${t.status} IN ('running', 'done', 'failed')`),
  ],
);

export const evalRunResults = pgTable(
  'eval_run_results',
  {
    runId: uuid('run_id')
      .notNull()
      .references(() => evalRuns.id, { onDelete: 'cascade' }),
    /** No FK: the result snapshot survives deleting the case. */
    caseId: uuid('case_id').notNull(),
    trial: integer('trial').notNull(),
    pass: boolean('pass').notNull(),
    found: boolean('found'),
    violated: boolean('violated'),
    actualFindings: jsonb('actual_findings'),
    dropped: jsonb('dropped'),
    noRepoContext: boolean('no_repo_context').notNull().default(false),
    error: text('error'),
  },
  (t) => [primaryKey({ columns: [t.runId, t.caseId, t.trial] })],
);

export const evalDatasets = pgTable(
  'eval_datasets',
  {
    ownerKind: text('owner_kind', { enum: ['skill', 'agent'] }).notNull(),
    ownerId: uuid('owner_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    version: integer('version').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.ownerKind, t.ownerId] }),
    index('eval_datasets_workspace_idx').on(t.workspaceId),
    check('eval_datasets_owner_kind_check', sql`${t.ownerKind} IN ('skill', 'agent')`),
  ],
);

export const conformanceChecks = pgTable('conformance_checks', {
  id: uuid('id').primaryKey().defaultRandom(),
  prId: uuid('pr_id')
    .notNull()
    .references(() => pullRequests.id, { onDelete: 'cascade' }),
  specId: text('spec_id').notNull(),
  completenessPct: doublePrecision('completeness_pct'),
  items: jsonb('items'),
});

export const composedReviews = pgTable('composed_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  prId: uuid('pr_id')
    .notNull()
    .references(() => pullRequests.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  verdict: text('verdict'),
  postedAt: timestamp('posted_at', { withTimezone: true }),
  githubReviewId: text('github_review_id'),
});
