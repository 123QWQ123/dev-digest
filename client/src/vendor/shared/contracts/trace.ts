import { z } from 'zod';
import { Finding } from './findings.js';
import { IntentConfidence, IntentSourceKind } from './review-api.js';

/**
 * Run trace. The ENTIRE trace of one run is persisted as a SINGLE
 * jsonb document in `run_traces` (not per-row). Live events stream via SSE
 * during the run; the full log is written once on completion.
 */

export const RunEventKind = z.enum(['info', 'tool', 'result', 'error']);
export type RunEventKind = z.infer<typeof RunEventKind>;

/** A single live-log line. `t` = elapsed timestamp string (e.g. "00.31"). */
export const RunLogLine = z.object({
  t: z.string(),
  kind: RunEventKind,
  msg: z.string(),
});
export type RunLogLine = z.infer<typeof RunLogLine>;

/** SSE payload streamed on `/runs/:id/events`. */
export const RunEvent = z.object({
  runId: z.string(),
  seq: z.number().int(),
  kind: RunEventKind,
  msg: z.string(),
  t: z.string(),
  data: z.unknown().optional(),
});
export type RunEvent = z.infer<typeof RunEvent>;

export const ToolCall = z.object({
  tool: z.string(),
  args: z.string(),
  meta: z.string().nullish(),
  ms: z.number().int(),
});
export type ToolCall = z.infer<typeof ToolCall>;

export const ContextOwnerKind = z.enum(['agent', 'skill']);
export type ContextOwnerKind = z.infer<typeof ContextOwnerKind>;

/**
 * `over_budget` is legacy: runs no longer apply a token cap (SPEC-01 rev 6), but traces stored
 * before that keep the value, so the enum still accepts it.
 */
export const ProjectContextStatus = z.enum(['included', 'over_budget', 'missing']);
export type ProjectContextStatus = z.infer<typeof ProjectContextStatus>;

/** One attached repo document as seen by a run: where it came from and whether it was injected. */
export const ProjectContextEntry = z.object({
  path: z.string(),
  source: z.object({ kind: ContextOwnerKind, name: z.string() }),
  tokens: z.number().int().nonnegative(),
  status: ProjectContextStatus,
});
export type ProjectContextEntry = z.infer<typeof ProjectContextEntry>;

export const PromptAssembly = z.object({
  system: z.string(),
  skills: z.string().nullish(),
  memory: z.string().nullish(),
  specs: z.string().nullish(),
  /** Callers-of-changed-symbols digest (T1.3); null when absent. */
  callers: z.string().nullish(),
  /** Repo skeleton / map (T3); null when absent. Enables per-slot token
      attribution in the run trace. */
  repo_map: z.string().nullish(),
  /** PR author's description/body (truncated); null when absent. */
  pr_description: z.string().nullish(),
  /** Derived PR intent section (untrusted); null when absent. */
  intent: z.string().nullish(),
  user: z.string(),
  /** Skills rendered into `skills`, in prompt order (M2); absent on older traces. */
  skills_used: z
    .array(z.object({ id: z.string(), name: z.string(), version: z.number().int() }))
    .optional(),
  /** Attached project-context documents with their status; absent on older traces / when none attached. */
  project_context: z.array(ProjectContextEntry).optional(),
});
export type PromptAssembly = z.infer<typeof PromptAssembly>;

export const PromptSlot = z.enum([
  'system',
  'skills',
  'memory',
  'specs',
  'callers',
  'repo_map',
  'pr_description',
  'intent',
  'user',
]);
export type PromptSlot = z.infer<typeof PromptSlot>;

export const PromptTokens = z.record(PromptSlot, z.number().int());
export type PromptTokens = z.infer<typeof PromptTokens>;

export const MemoryPulled = z.object({
  pr: z.number().int().nullish(),
  text: z.string(),
});
export type MemoryPulled = z.infer<typeof MemoryPulled>;

export const RunStats = z.object({
  duration_ms: z.number().int(),
  tokens_in: z.number().int(),
  tokens_out: z.number().int(),
  /** USD; absent on traces written before M1, null when unknown. */
  cost_usd: z.number().nullish(),
  findings: z.number().int(),
  grounding: z.string(),
});
export type RunStats = z.infer<typeof RunStats>;

/** The single-document trace stored in `run_traces.trace`. */
export const RunTrace = z.object({
  config: z.object({
    agent: z.string(),
    version: z.string().nullish(),
    provider: z.string().nullish(),
    model: z.string(),
    pr: z.number().int().nullish(),
    source: z.enum(['local', 'ci']).default('local'),
  }),
  stats: RunStats,
  prompt_assembly: PromptAssembly,
  /** Token count per non-empty prompt slot (M2); absent on older traces. */
  prompt_tokens: PromptTokens.optional(),
  /** Intent used for this run (refs/counts only); null/absent when none. */
  intent: z
    .object({
      derived_at: z.string(),
      head_sha: z.string(),
      provider: z.string(),
      model: z.string(),
      confidence: IntentConfidence,
      sources: z.array(
        z.object({
          kind: IntentSourceKind,
          ref: z.string().nullable(),
          status: z.enum(['used', 'truncated', 'unresolved']),
        }),
      ),
      cache: z.enum(['hit', 'derived']),
    })
    .nullish(),
  /** Findings removed before persisting (grounding + `out_of_scope`) — audit trail. */
  dropped: z.array(z.object({ finding: Finding, reason: z.string() })).optional(),
  tool_calls: z.array(ToolCall),
  raw_output: z.string(),
  memory_pulled: z.array(MemoryPulled),
  specs_read: z.array(z.string()),
  log: z.array(RunLogLine),
});
export type RunTrace = z.infer<typeof RunTrace>;

/**
 * One row of a PR's run history (every agent_runs row, any status). Surfaced on
 * the PR page so runs — including FAILED ones with their error — survive reload.
 */
export const RunSummary = z.object({
  run_id: z.string(),
  agent_id: z.string().nullable(),
  agent_name: z.string().nullable(),
  provider: z.string().nullable(),
  model: z.string().nullable(),
  status: z.string().nullable(), // running | done | failed | cancelled
  error: z.string().nullable(),
  duration_ms: z.number().int().nullable(),
  tokens_in: z.number().int().nullable(),
  tokens_out: z.number().int().nullable(),
  /** USD; null = unknown (pre-M1, failed/cancelled, unpriced model). */
  cost_usd: z.number().nullable(),
  findings_count: z.number().int().nullable(),
  grounding: z.string().nullable(),
  ran_at: z.string().nullable(),
  // Review outcome, denormalized onto the run row at completion (the timeline
  // has no FK to the review). score = the review's 0-100 score; blockers =
  // findings that trip the agent's gate. Null on failed/cancelled runs.
  score: z.number().int().nullable(),
  blockers: z.number().int().nullable(),
});
export type RunSummary = z.infer<typeof RunSummary>;
