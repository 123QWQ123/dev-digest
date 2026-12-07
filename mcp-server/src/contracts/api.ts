import { z } from 'zod';

/**
 * The DevDigest HTTP API responses this package reads, as its OWN zod schemas.
 *
 * mcp-server talks to DevDigest only over HTTP, so it does not import the server's
 * `@devdigest/shared`: these are the wire shapes of the 9 allowlisted routes, kept to
 * what the tools use. `z.object` strips unknown keys, so new server fields never break
 * parsing; a removed or renamed field fails `safeParse` and the tool returns
 * `bad_api_response` with a next step (never a silent wrong answer).
 * Source of truth for the wire format: server/src/vendor/shared/contracts/*.
 */

export const Severity = z.enum(['CRITICAL', 'WARNING', 'SUGGESTION']);
export type Severity = z.infer<typeof Severity>;

export const Verdict = z.enum(['request_changes', 'approve', 'comment']);
export type Verdict = z.infer<typeof Verdict>;

/** `GET /agents` item. */
export const Agent = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  provider: z.string(),
  model: z.string(),
  /** Read but never returned by a tool. */
  system_prompt: z.string(),
  enabled: z.boolean(),
  version: z.number().int(),
  strategy: z.string().optional(),
  ci_fail_on: z.string().optional(),
  repo_intel: z.boolean().optional(),
});
export type Agent = z.infer<typeof Agent>;

/** `GET /repos` item. */
export const Repo = z.object({
  id: z.string(),
  workspace_id: z.string(),
  owner: z.string(),
  name: z.string(),
  full_name: z.string(),
  default_branch: z.string(),
  clone_path: z.string().nullable(),
  last_polled_at: z.string().nullable(),
  created_by: z.string().nullable(),
});
export type Repo = z.infer<typeof Repo>;

/** `GET /repos/:id/pulls` item. */
export const PrMeta = z.object({
  id: z.string().nullish(),
  number: z.number().int(),
  title: z.string(),
  author: z.string(),
  branch: z.string(),
  base: z.string(),
  head_sha: z.string(),
  additions: z.number().int(),
  deletions: z.number().int(),
  files_count: z.number().int(),
  status: z.string(),
});
export type PrMeta = z.infer<typeof PrMeta>;

/** A persisted finding inside a review. */
export const FindingRecord = z.object({
  id: z.string(),
  severity: Severity,
  category: z.string(),
  title: z.string(),
  file: z.string(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  rationale: z.string(),
  suggestion: z.string().nullish(),
  confidence: z.number(),
  scope: z.enum(['in', 'out']).nullable().catch(null),
  review_id: z.string(),
  accepted_at: z.string().nullable(),
  dismissed_at: z.string().nullable(),
});
export type FindingRecord = z.infer<typeof FindingRecord>;

/** `GET /pulls/:id/reviews` item. */
export const ReviewRecord = z.object({
  id: z.string(),
  pr_id: z.string(),
  agent_id: z.string().nullable(),
  run_id: z.string().nullable(),
  agent_name: z.string().nullish(),
  kind: z.enum(['summary', 'review']),
  verdict: Verdict.nullable(),
  summary: z.string().nullable(),
  score: z.number().int().nullable(),
  model: z.string().nullable(),
  out_of_scope_dropped: z.number().int(),
  created_at: z.string(),
  findings: z.array(FindingRecord),
});
export type ReviewRecord = z.infer<typeof ReviewRecord>;

/** `POST /pulls/:id/review` (body `{agentId}`). */
export const ReviewRunResponse = z.object({
  pr_id: z.string(),
  runs: z.array(z.object({ run_id: z.string(), agent_id: z.string(), agent_name: z.string() })),
  reviews: z.array(ReviewRecord),
});
export type ReviewRunResponse = z.infer<typeof ReviewRunResponse>;

/** `GET /pulls/:id/runs` item. status: running | done | failed | cancelled. */
export const RunSummary = z.object({
  run_id: z.string(),
  agent_id: z.string().nullable(),
  agent_name: z.string().nullable(),
  provider: z.string().nullable(),
  model: z.string().nullable(),
  status: z.string().nullable(),
  error: z.string().nullable(),
  duration_ms: z.number().int().nullable(),
  tokens_in: z.number().int().nullable(),
  tokens_out: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  findings_count: z.number().int().nullable(),
  grounding: z.string().nullable(),
  ran_at: z.string().nullable(),
  score: z.number().int().nullable(),
  blockers: z.number().int().nullable(),
});
export type RunSummary = z.infer<typeof RunSummary>;

/** `GET /repos/:id/conventions`. */
export const ConventionCandidate = z.object({
  id: z.string(),
  rule: z.string(),
  evidence_path: z.string(),
  /** Read but never returned by a tool (code). */
  evidence_snippet: z.string(),
  confidence: z.number(),
  accepted: z.boolean(),
  evidence_lines: z.object({ start: z.number().int(), end: z.number().int() }).nullish(),
  created_at: z.string().nullish(),
});
export type ConventionCandidate = z.infer<typeof ConventionCandidate>;

export const ConventionList = z.object({
  items: z.array(ConventionCandidate),
  last_scan_at: z.string().nullable(),
});
export type ConventionList = z.infer<typeof ConventionList>;

/** `GET /pulls/:id/blast`. */
export const BlastDegradedReason = z.enum(['flag_off', 'index_failed', 'index_partial', 'repo_too_large', 'no_data']);
export type BlastDegradedReason = z.infer<typeof BlastDegradedReason>;

export const BlastRadiusReport = z.object({
  changed_symbols: z.array(z.object({ name: z.string(), file: z.string(), kind: z.string() })),
  downstream: z.array(
    z.object({
      symbol: z.string(),
      file: z.string(),
      callers: z.array(z.object({ name: z.string(), file: z.string(), line: z.number().int() })),
      endpoints_affected: z.array(z.string()),
      crons_affected: z.array(z.string()),
      truncated: z.boolean(),
    }),
  ),
  summary: z.string(),
  degraded: z.boolean(),
  reason: BlastDegradedReason.nullable(),
  indexed_sha: z.string().nullable(),
  stats: z.object({
    symbols: z.number().int(),
    callers: z.number().int(),
    endpoints: z.number().int(),
    crons: z.number().int(),
    files: z.number().int(),
  }),
  limits: z.object({ max_callers_per_symbol: z.number().int(), depth: z.literal(1) }),
});
export type BlastRadiusReport = z.infer<typeof BlastRadiusReport>;

/** Error body of any non-2xx response. */
export const ApiErrorBody = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;
