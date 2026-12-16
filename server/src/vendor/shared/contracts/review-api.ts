import { z } from 'zod';
import { Finding, Verdict } from './findings.js';
import { Intent, SmartDiff } from './brief.js';

/**
 * A2 — Review-Core API surface contracts. These extend the core
 * Review/Finding/Intent/SmartDiff contracts with the persisted/transport shapes
 * the reviewer endpoints return. A2 owns this file; the barrel re-exports it.
 *
 * Distinct from `Finding` (the raw LLM-output unit): `FindingRecord` adds the
 * persisted row identity + action timestamps so the UI can render accept/dismiss
 * state and the `review_id` it belongs to.
 */

export const FindingRecord = Finding.extend({
  review_id: z.string(),
  accepted_at: z.string().nullable(),
  dismissed_at: z.string().nullable(),
});
export type FindingRecord = z.infer<typeof FindingRecord>;

/** A persisted review with its kept findings + grounding summary. */
export const ReviewRecord = z.object({
  id: z.string(),
  pr_id: z.string(),
  /**
   * Finding attribution: every finding of this review belongs to this agent run.
   * Shared contract, also read by the Export to CI feature.
   */
  agent_id: z.string().nullable(),
  /** See `agent_id`: the agent run that produced this review's findings. */
  run_id: z.string().nullable(),
  agent_name: z.string().nullish(),
  kind: z.enum(['summary', 'review']),
  verdict: Verdict.nullable(),
  summary: z.string().nullable(),
  score: z.number().int().nullable(),
  model: z.string().nullable(),
  grounding: z.string().nullish(),
  /** Findings hidden by the scope filter (out-of-scope WARNING/SUGGESTION). */
  out_of_scope_dropped: z.number().int(),
  created_at: z.string(),
  findings: z.array(FindingRecord),
});
export type ReviewRecord = z.infer<typeof ReviewRecord>;

/**
 * Response of `POST /pulls/:id/review`. Each requested agent produces a run that
 * streams over SSE at `/runs/:runId/events`; clients subscribe per run. The
 * persisted reviews are also returned once the (synchronous) run completes.
 */
export const ReviewRunTarget = z.object({
  run_id: z.string(),
  agent_id: z.string(),
  agent_name: z.string(),
});
export type ReviewRunTarget = z.infer<typeof ReviewRunTarget>;

export const ReviewRunResponse = z.object({
  pr_id: z.string(),
  runs: z.array(ReviewRunTarget),
  reviews: z.array(ReviewRecord),
  /** Set only for `agentIds` requests; absent for the legacy `{agentId}` / `{all}` bodies. */
  multi_run_id: z.string().optional(),
});
export type ReviewRunResponse = z.infer<typeof ReviewRunResponse>;

/** Intent persisted for a PR (the Intent plus the pr_id it scopes). */
export const PrIntentRecord = Intent.extend({ pr_id: z.string() });
export type PrIntentRecord = z.infer<typeof PrIntentRecord>;

export const IntentConfidence = z.enum(['high', 'medium', 'low']);
export type IntentConfidence = z.infer<typeof IntentConfidence>;

export const IntentSourceKind = z.enum([
  'title',
  'description',
  'issue',
  'plan',
  'spec',
  'commits',
  'outline',
  'external',
]);
export type IntentSourceKind = z.infer<typeof IntentSourceKind>;

/** Where a piece of the intent came from. Refs and counts only — never content. */
export const IntentSource = z.object({
  kind: IntentSourceKind,
  ref: z.string().nullable(), // '#12', 'docs/plans/x.md', external HOST only
  chars: z.number().int(),
  tokens: z.number().int(),
  status: z.enum(['used', 'truncated', 'unresolved']),
});
export type IntentSource = z.infer<typeof IntentSource>;

/** Derived intent of a PR at a given head SHA (`GET/POST /pulls/:id/intent`). */
export const PrIntent = PrIntentRecord.extend({
  head_sha: z.string(),
  derived_at: z.string(),
  confidence: IntentConfidence,
  sources: z.array(IntentSource),
  provider: z.string(),
  model: z.string(),
  /** stored head_sha !== the PR's current head_sha */
  stale: z.boolean(),
});
export type PrIntent = z.infer<typeof PrIntent>;

export const IntentDeriveInput = z.object({ force: z.boolean().optional() }).strict();
export type IntentDeriveInput = z.infer<typeof IntentDeriveInput>;

/**
 * Smart-diff response for a PR: the SmartDiff plus the ids of the latest review round
 * (newest `kind:'review'` per agent). The server is the single owner of that rule; the
 * client picks the finding cards by these ids instead of re-deriving the round.
 */
export const SmartDiffResponse = SmartDiff.extend({
  round_review_ids: z.array(z.string()),
});
export type SmartDiffResponse = z.infer<typeof SmartDiffResponse>;
