import { createHash } from 'node:crypto';
import type { EvalCaseRecord, EvalCaseFieldErrors } from '@devdigest/shared';
import { FindingCategory, Severity } from '@devdigest/shared';
import type { CaseState } from './domain/dataset.js';
import type { StoredCase, SnapshotCaseFull } from './ports.js';
import { AppError, ExternalServiceError } from '../../platform/errors.js';
import { failureReason, type LlmFailureReason } from '../_shared/llm-failure.js';
import { parseUnifiedDiff } from '@devdigest/reviewer-core';
import { validateCaseEditorInput } from './domain/validation.js';
import { EvalInputError } from './errors.js';
import { MSG_BAD_CASE_CHECK, MSG_BAD_HOST, MSG_BAD_OWNER_CHOICE, MSG_BAD_TRIALS } from './constants.js';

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

/** Severity / category copied from a finding (text columns): a value outside the enums shows as none. */
export function findingLabels(
  severity: string | null,
  category: string | null,
): { severity: Severity | null; category: FindingCategory | null } {
  return {
    severity: Severity.safeParse(severity).data ?? null,
    category: FindingCategory.safeParse(category).data ?? null,
  };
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

export function toRecord(
  c: StoredCase,
  lastResult: EvalCaseRecord['last_result'],
  checkRunning: boolean,
): EvalCaseRecord {
  return {
    id: c.id,
    owner_kind: c.ownerKind,
    owner_id: c.ownerId,
    name: c.name,
    kind: c.kind,
    status: c.status,
    source_finding_id: c.sourceFindingId,
    pr_id: c.prId,
    file: c.file,
    start_line: c.startLine,
    end_line: c.endLine,
    ...findingLabels(c.severity, c.category),
    title: c.title,
    notes: c.notes,
    created_at: c.createdAt.toISOString(),
    updated_at: c.updatedAt.toISOString(),
    last_result: lastResult,
    check_running: checkRunning,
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

type Issue = { path: (string | number)[]; message: string };

/**
 * The zod issues behind a route's attached validation error (`attachValidation: true`).
 * fastify-type-provider-zod puts each issue in `validation[i].params.issue`.
 */
export function validationIssues(err: { validation?: unknown }): Issue[] {
  const items = Array.isArray(err.validation) ? err.validation : [];
  const out: Issue[] = [];
  for (const v of items) {
    const issue = (v as { params?: { issue?: Partial<Issue> } }).params?.issue;
    if (issue && Array.isArray(issue.path) && typeof issue.message === 'string') {
      out.push({ path: issue.path, message: issue.message });
    }
  }
  return out;
}

/**
 * Case Editor body failed its schema (AC-9): report every broken field at once —
 * the diff-based rules on what was typed, then the shape errors on top.
 */
export function caseCreateInputError(issues: Issue[], body: unknown): EvalInputError {
  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' ? v : 1);
  const semantic = validateCaseEditorInput(
    { name: str(raw.name), file: str(raw.file), start_line: num(raw.start_line), end_line: num(raw.end_line) },
    parseUnifiedDiff(str(raw.diff)),
  );
  return new EvalInputError('Invalid eval case', { ...semantic, ...fieldErrorsFromIssues(issues) });
}

/** Case edit body failed its schema → 400 per field (AC-11). */
export function casePatchInputError(issues: Issue[]): EvalInputError {
  return new EvalInputError('Invalid eval case', fieldErrorsFromIssues(issues));
}

/** Case-check body failed its schema (e.g. a host id that is not a uuid). */
export function caseCheckInputError(): EvalInputError {
  return new EvalInputError(MSG_BAD_CASE_CHECK);
}

/** Run start body failed its schema. */
export function runStartInputError(): EvalInputError {
  return new EvalInputError(MSG_BAD_TRIALS);
}

/** Skill run start body failed its schema: name the broken field (S7/AC-10). */
export function skillRunStartInputError(issues: Issue[]): EvalInputError {
  return new EvalInputError(issues.some((i) => i.path[0] === 'trials') ? MSG_BAD_TRIALS : MSG_BAD_HOST);
}

/** Owner choice of "Turn into eval case" failed its schema. */
export function ownerChoiceInputError(): EvalInputError {
  return new EvalInputError(MSG_BAD_OWNER_CHOICE);
}
