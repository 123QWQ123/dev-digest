import { z } from 'zod';
import {
  Agent,
  BlastRadiusReport,
  ConventionCandidate,
  FindingRecord,
  ReviewRecord,
  Severity,
} from '@devdigest/shared';

// ---------------------------------------------------------------------------
// Limits shared by the projection and the tools.
// ---------------------------------------------------------------------------
export const LIMITS = {
  summary: 500,
  title: 200,
  file: 300,
  rationale: 500,
  suggestion: 300,
  agentDescription: 300,
  agentName: 100,
  rule: 500,
  evidencePath: 300,
  message: 300,
  maxFindings: 50,
  maxFindingsFull: 20,
  defaultFindings: 20,
  maxConventions: 50,
  maxBlastGroups: 50,
  maxBlastSymbols: 100,
  blastBudgetChars: 36_000,
  symbolName: 200,
  endpoint: 200,
  defaultConventions: 30,
} as const;

export const WAIT = { defaultSeconds: 120, minSeconds: 10, maxSeconds: 300, pollMs: 2_000 } as const;

// ---------------------------------------------------------------------------
// Input shapes: flat scalars only (no nested objects, no arrays).
// Bounds are NOT enforced by zod: an SDK input-validation error carries no "Next step:".
// `repo` format and `pr` are checked in the handler (ToolError with a next step); numeric
// options are clamped into range instead of rejected. Ranges stay in the descriptions.
// ---------------------------------------------------------------------------
/** Trimmed string: stray spaces from copy-paste (e.g. an Inspector field) never break matching. */
const text = () => z.string().trim();
/** Optional trimmed string; blank counts as not given. */
const optionalText = () =>
  z
    .string()
    .trim()
    .optional()
    .transform((s) => (s === '' ? undefined : s));

const repo = text().describe('Repository as "owner/name", e.g. "acme/api" (a DevDigest repo id also works)');
const pr = z.number().describe('Pull request number (positive integer), e.g. 3');

/** Integer option clamped into [min, max]; out-of-range input is corrected, not rejected. */
const clampedInt = (min: number, max: number, def: number) =>
  z
    .number()
    .default(def)
    .transform((n) => Math.min(max, Math.max(min, Math.trunc(n))));
const minSeverity = Severity.default('SUGGESTION').describe(
  'Return only findings at or above this severity (CRITICAL > WARNING > SUGGESTION)',
);

export const listAgentsShape = {
  include_disabled: z.boolean().default(false).describe('Also list disabled agents (they cannot run)'),
};

export const runAgentOnPrShape = {
  repo,
  pr,
  agent: text().describe('Agent id from list_agents (an exact agent name is tolerated)'),
  min_severity: minSeverity,
  limit: clampedInt(1, LIMITS.maxFindings, LIMITS.defaultFindings).describe('Max findings returned (1-50)'),
  wait_seconds: clampedInt(WAIT.minSeconds, WAIT.maxSeconds, WAIT.defaultSeconds).describe('How long to wait for the review before returning status "running" (10-300)'),
};

export const getFindingsShape = {
  repo,
  pr,
  run_id: optionalText().describe('A run id from run_agent_on_pr; default: latest finished run'),
  agent: optionalText().describe('Agent id from list_agents: only consider that agent\'s latest run'),
  min_severity: minSeverity,
  limit: clampedInt(1, LIMITS.maxFindings, LIMITS.defaultFindings).describe('Max findings returned (1-50; at most 20 with detail "full")'),
  detail: z
    .enum(['concise', 'full'])
    .default('concise')
    .describe('"full" adds rationale, suggestion and confidence to each finding'),
};

export const getConventionsShape = {
  repo,
  include_candidates: z
    .boolean()
    .default(false)
    .describe('Also return conventions the user has not accepted yet'),
  limit: clampedInt(1, LIMITS.maxConventions, LIMITS.defaultConventions).describe('Max conventions returned (1-50)'),
};

export const getBlastRadiusShape = { repo, pr };

export const ListAgentsArgs = z.object(listAgentsShape);
export const RunAgentOnPrArgs = z.object(runAgentOnPrShape);
export const GetFindingsArgs = z.object(getFindingsShape);
export const GetConventionsArgs = z.object(getConventionsShape);
export const GetBlastRadiusArgs = z.object(getBlastRadiusShape);

export type ListAgentsArgs = z.infer<typeof ListAgentsArgs>;
export type RunAgentOnPrArgs = z.infer<typeof RunAgentOnPrArgs>;
export type GetFindingsArgs = z.infer<typeof GetFindingsArgs>;
export type GetConventionsArgs = z.infer<typeof GetConventionsArgs>;
export type GetBlastRadiusArgs = z.infer<typeof GetBlastRadiusArgs>;

// ---------------------------------------------------------------------------
// Output schemas, derived from the shared contracts. `system_prompt` and code
// snippets are never part of them.
// ---------------------------------------------------------------------------
export const FindingState = z.enum(['open', 'accepted', 'dismissed']);
export type FindingState = z.infer<typeof FindingState>;

export const ConciseFinding = FindingRecord.pick({
  severity: true,
  category: true,
  title: true,
  file: true,
  start_line: true,
  end_line: true,
  scope: true,
}).extend({
  state: FindingState,
  /** detail "full" only. */
  rationale: z.string().optional(),
  suggestion: z.string().optional(),
  confidence: z.number().optional(),
});
export type ConciseFinding = z.infer<typeof ConciseFinding>;

export const SeverityCounts = z.object({
  critical: z.number().int(),
  warning: z.number().int(),
  suggestion: z.number().int(),
});
export type SeverityCounts = z.infer<typeof SeverityCounts>;

export const RunOutput = z.object({
  run_id: z.string(),
  status: z.enum(['done', 'running']),
  repo: z.string(),
  pr: z.number().int(),
  agent_id: z.string().nullable(),
  agent_name: z.string().nullable(),
  verdict: ReviewRecord.shape.verdict,
  score: z.number().int().nullable(),
  summary: z.string().nullable(),
  counts: SeverityCounts,
  findings: z.array(ConciseFinding),
  returned: z.number().int(),
  total_matching: z.number().int(),
  truncated: z.boolean(),
  duration_ms: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  next_step: z.string().optional(),
});
export type RunOutput = z.infer<typeof RunOutput>;

export const GetFindingsOutput = RunOutput.extend({ out_of_scope_dropped: z.number().int() });
export type GetFindingsOutput = z.infer<typeof GetFindingsOutput>;

export const AgentSummary = Agent.pick({
  id: true,
  name: true,
  description: true,
  model: true,
  enabled: true,
});
export type AgentSummary = z.infer<typeof AgentSummary>;

export const ListAgentsOutput = z.object({
  agents: z.array(AgentSummary),
  next_step: z.string().optional(),
});
export type ListAgentsOutput = z.infer<typeof ListAgentsOutput>;

export const ConventionSummary = ConventionCandidate.pick({
  rule: true,
  evidence_path: true,
  evidence_lines: true,
  confidence: true,
  accepted: true,
});
export type ConventionSummary = z.infer<typeof ConventionSummary>;

export const GetConventionsOutput = z.object({
  repo: z.string(),
  last_scan_at: z.string().nullable(),
  conventions: z.array(ConventionSummary),
  total: z.number().int(),
  truncated: z.boolean(),
  next_step: z.string().optional(),
});
export type GetConventionsOutput = z.infer<typeof GetConventionsOutput>;

/** The route's BlastRadiusReport as is, plus the resolved repo/pr and the output-budget flag. */
export const GetBlastRadiusOutput = BlastRadiusReport.extend({
  repo: z.string(),
  pr: z.number().int(),
  /** True only when the safety caps (50 groups / 100 symbols / size budget) cut the map. */
  truncated: z.boolean(),
  next_step: z.string().optional(),
});
export type GetBlastRadiusOutput = z.infer<typeof GetBlastRadiusOutput>;
