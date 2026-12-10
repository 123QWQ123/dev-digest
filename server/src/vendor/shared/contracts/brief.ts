import { z } from 'zod';

/**
 * PR Brief building blocks: Intent, Blast radius, Risks, PR History,
 * Smart Diff. Composed into PrBrief.
 */

// ---- Intent ----
export const Intent = z.object({
  intent: z.string(),
  in_scope: z.array(z.string()),
  out_of_scope: z.array(z.string()),
});
export type Intent = z.infer<typeof Intent>;

// ---- Blast radius ----
export const ChangedSymbol = z.object({
  name: z.string(),
  file: z.string(),
  kind: z.string(),
});
export type ChangedSymbol = z.infer<typeof ChangedSymbol>;

export const BlastCaller = z.object({
  name: z.string(),
  file: z.string(),
  line: z.number().int(),
});
export type BlastCaller = z.infer<typeof BlastCaller>;

export const DownstreamImpact = z.object({
  symbol: z.string(),
  callers: z.array(BlastCaller),
  endpoints_affected: z.array(z.string()),
  crons_affected: z.array(z.string()),
});
export type DownstreamImpact = z.infer<typeof DownstreamImpact>;

export const BlastRadius = z.object({
  changed_symbols: z.array(ChangedSymbol),
  downstream: z.array(DownstreamImpact),
  summary: z.string(),
});
export type BlastRadius = z.infer<typeof BlastRadius>;

// Report returned by GET /pulls/:id/blast: BlastRadius plus index-state metadata.
// Extends (not changes) BlastRadius, so PrBrief and stored briefs stay valid.
export const BlastDegradedReason = z.enum([
  'flag_off',
  'index_failed',
  'index_partial',
  'repo_too_large',
  'no_data',
]);
export type BlastDegradedReason = z.infer<typeof BlastDegradedReason>;

export const BlastStats = z.object({
  symbols: z.number().int(),
  callers: z.number().int(),
  endpoints: z.number().int(),
  crons: z.number().int(),
  files: z.number().int(),
});
export type BlastStats = z.infer<typeof BlastStats>;

export const DownstreamImpactReport = DownstreamImpact.extend({
  file: z.string(),
  truncated: z.boolean(),
});
export type DownstreamImpactReport = z.infer<typeof DownstreamImpactReport>;

export const BlastRadiusReport = BlastRadius.extend({
  downstream: z.array(DownstreamImpactReport),
  degraded: z.boolean(),
  reason: BlastDegradedReason.nullable(),
  indexed_sha: z.string().nullable(),
  stats: BlastStats,
  limits: z.object({
    max_callers_per_symbol: z.number().int(),
    depth: z.literal(1),
  }),
});
export type BlastRadiusReport = z.infer<typeof BlastRadiusReport>;

// ---- Risks ----
export const RiskSeverity = z.enum(['high', 'medium', 'low']);
export type RiskSeverity = z.infer<typeof RiskSeverity>;

export const Risk = z.object({
  kind: z.string(),
  title: z.string(),
  explanation: z.string(),
  severity: RiskSeverity,
  file_refs: z.array(z.string()),
});
export type Risk = z.infer<typeof Risk>;

export const Risks = z.object({
  risks: z.array(Risk),
});
export type Risks = z.infer<typeof Risks>;

// ---- PR History ----
export const PrHistoryItem = z.object({
  pr_number: z.number().int(),
  title: z.string(),
  merged_at: z.string(),
  author: z.string(),
  files_overlap: z.array(z.string()),
  notes: z.string(),
});
export type PrHistoryItem = z.infer<typeof PrHistoryItem>;

export const PrHistory = z.object({
  history: z.array(PrHistoryItem),
});
export type PrHistory = z.infer<typeof PrHistory>;

export const PrHistoryReport = PrHistory.extend({
  status: z.enum(['ok', 'unavailable']),
  reason: z.enum(['no_token', 'github_error', 'no_files']).nullable(),
  files_considered: z.number().int(),
  files_total: z.number().int(),
});
export type PrHistoryReport = z.infer<typeof PrHistoryReport>;

// ---- Smart Diff ----
export const SmartDiffRole = z.enum(['core', 'tests', 'wiring', 'docs', 'boilerplate']);
export type SmartDiffRole = z.infer<typeof SmartDiffRole>;

export const SmartDiffFile = z.object({
  path: z.string(),
  pseudocode_summary: z.string().nullish(),
  additions: z.number().int(),
  deletions: z.number().int(),
  finding_lines: z.array(z.number().int()),
});
export type SmartDiffFile = z.infer<typeof SmartDiffFile>;

export const SmartDiffGroup = z.object({
  role: SmartDiffRole,
  files: z.array(SmartDiffFile),
});
export type SmartDiffGroup = z.infer<typeof SmartDiffGroup>;

export const ProposedSplit = z.object({
  name: z.string(),
  files: z.array(z.string()),
});
export type ProposedSplit = z.infer<typeof ProposedSplit>;

export const SmartDiff = z.object({
  groups: z.array(SmartDiffGroup),
  split_suggestion: z.object({
    too_big: z.boolean(),
    total_lines: z.number().int(),
    proposed_splits: z.array(ProposedSplit),
  }),
});
export type SmartDiff = z.infer<typeof SmartDiff>;

// ---- Composed PR Brief (pr_brief.json) ----
// A grounded file reference. `file` is a plain path; lines are separate numbers, so a
// path that itself ends in `:12` cannot collide with a `path:line` display string.
export const BriefFileRef = z.object({
  file: z.string(),
  start_line: z.number().int().nullable(),
  end_line: z.number().int().nullable(),
});
export type BriefFileRef = z.infer<typeof BriefFileRef>;

// `refs` is the source of truth; `file_refs` are derived display strings only.
export const BriefRisk = Risk.extend({ refs: z.array(BriefFileRef) });
export type BriefRisk = z.infer<typeof BriefRisk>;

export const BriefFocusItem = z.object({
  file: z.string(),
  line: z.number().int().nullable(),
  reason: z.string(),
});
export type BriefFocusItem = z.infer<typeof BriefFocusItem>;

export const BriefMissingInput = z.enum(['intent', 'blast']);
export type BriefMissingInput = z.infer<typeof BriefMissingInput>;

export const BriefTrimmedInput = z.enum([
  'documents',
  'blast_callers',
  'issue',
  'description',
  'file_stats',
]);
export type BriefTrimmedInput = z.infer<typeof BriefTrimmedInput>;

// intent / blast are the snapshots sent to the model; null = that input was missing.
export const PrBrief = z.object({
  intent: Intent.nullable(),
  blast: BlastRadius.nullable(),
  risks: z.object({ risks: z.array(BriefRisk) }),
  history: PrHistory,
  summary: z.string(),
  review_focus: z.array(BriefFocusItem),
});
export type PrBrief = z.infer<typeof PrBrief>;

// Stored / returned record: the brief plus generation metadata.
export const PrBriefRecord = PrBrief.extend({
  pr_id: z.string(),
  head_sha: z.string(),
  generated_at: z.string(),
  missing_inputs: z.array(BriefMissingInput),
  intent_stale: z.boolean(),
  trimmed_inputs: z.array(BriefTrimmedInput),
  file_snapshot: z.object({
    complete: z.boolean(),
    files_read: z.number().int(),
    files_total: z.number().int(),
  }),
  provider: z.string(),
  model: z.string(),
  tokens_in: z.number().int(),
  tokens_out: z.number().int(),
  cost_usd: z.number().nullable(),
});
export type PrBriefRecord = z.infer<typeof PrBriefRecord>;
