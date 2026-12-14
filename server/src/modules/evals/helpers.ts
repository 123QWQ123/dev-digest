import { createHash } from 'node:crypto';
import type { EvalCaseRecord, EvalCaseFieldErrors, EvalMetrics } from '@devdigest/shared';
import type { CaseState } from './domain/dataset.js';
import type { StoredCase, SnapshotCaseFull } from './ports.js';
import { AppError, ExternalServiceError } from '../../platform/errors.js';
import { failureReason, type LlmFailureReason } from '../_shared/llm-failure.js';

/** JSON with object keys sorted, so equal data always hashes equal. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** sha256 of the canonical case snapshot (cases ordered by id). */
export function datasetHash(cases: SnapshotCaseFull[]): string {
  const ordered = [...cases].sort((a, b) => a.id.localeCompare(b.id));
  return createHash('sha256').update(canonicalJson(ordered)).digest('hex');
}

export function caseState(c: StoredCase): CaseState {
  return {
    name: c.name,
    kind: c.kind,
    status: c.status,
    file: c.file,
    start_line: c.startLine,
    end_line: c.endLine,
    notes: c.notes,
  };
}

export function toSnapshotCase(c: StoredCase): SnapshotCaseFull {
  return {
    id: c.id,
    name: c.name,
    kind: c.kind,
    file: c.file,
    start_line: c.startLine,
    end_line: c.endLine,
    pr_id: c.prId,
    diff: c.inputDiff,
  };
}

export function toRecord(c: StoredCase, lastResult: EvalCaseRecord['last_result']): EvalCaseRecord {
  return {
    id: c.id,
    owner_kind: 'agent',
    owner_id: c.ownerId,
    name: c.name,
    kind: c.kind,
    status: c.status,
    source_finding_id: c.sourceFindingId,
    pr_id: c.prId,
    file: c.file,
    start_line: c.startLine,
    end_line: c.endLine,
    severity: c.severity,
    category: c.category,
    title: c.title,
    notes: c.notes,
    created_at: c.createdAt.toISOString(),
    updated_at: c.updatedAt.toISOString(),
    last_result: lastResult,
  };
}

/** Map a zod issue list of the Case Editor payload onto its form fields. */
export function fieldErrorsFromIssues(issues: { path: (string | number)[]; message: string }[]): EvalCaseFieldErrors {
  const out: EvalCaseFieldErrors = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (key === 'name' || key === 'diff' || key === 'file') out[key] ??= issue.message;
    else if (key === 'start_line' || key === 'end_line') out.lines ??= issue.message;
  }
  return out;
}

/** Trial means are stored as-is (double precision), never rounded. */
export function metricsToColumns(m: EvalMetrics) {
  return {
    recall: m.recall,
    precision: m.precision,
    groundingPassRate: m.grounding_pass_rate,
    tracesPassed: m.traces_passed,
    tracesTotal: m.traces_total,
    unlabeled: m.unlabeled,
    invalidCitations: m.invalid_citations,
  };
}

/** Shorten a provider message to something safe to show (no stack, bounded). */
export function readableReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const firstLine = raw.split('\n')[0] ?? raw;
  return firstLine.length > 300 ? `${firstLine.slice(0, 297)}...` : firstLine;
}

const RUN_FAILURE_TEXT: Record<Exclude<LlmFailureReason, `http_${number}`>, string> = {
  schema_validation: "The model's answer did not match the review schema",
  no_choices: 'The LLM provider returned no answer',
  input_too_large: 'The review input was too large',
  timeout: 'The model call timed out',
  connection: 'Could not reach the LLM provider',
  unknown: 'The model call failed',
};

/**
 * User-readable reason of a failed case-trial or run, safe to store and show (AC-16). Our own
 * AppError messages (e.g. "OPENROUTER_API_KEY is not configured") are kept; anything that may carry
 * provider text — an ExternalServiceError, an SDK or adapter error — becomes a fixed sentence.
 */
export function runFailureReason(err: unknown): string {
  if (err instanceof AppError && !(err instanceof ExternalServiceError)) return readableReason(err);
  const reason = failureReason(err);
  return reason.startsWith('http_')
    ? `The LLM provider returned HTTP ${reason.slice('http_'.length)}`
    : RUN_FAILURE_TEXT[reason as keyof typeof RUN_FAILURE_TEXT];
}
