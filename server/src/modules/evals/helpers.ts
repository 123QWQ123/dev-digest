import { createHash } from 'node:crypto';
import type { EvalCaseRecord, EvalCaseFieldErrors, EvalMetrics } from '@devdigest/shared';
import type { CaseState } from './domain/dataset.js';
import type { StoredCase, SnapshotCaseFull } from './ports.js';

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

/** Counters are stored as ints; ratios stay as they are. */
export function metricsToColumns(m: EvalMetrics) {
  return {
    recall: m.recall,
    precision: m.precision,
    groundingPassRate: m.grounding_pass_rate,
    tracesPassed: Math.round(m.traces_passed),
    tracesTotal: m.traces_total,
    unlabeled: Math.round(m.unlabeled),
    invalidCitations: Math.round(m.invalid_citations),
  };
}

/** Shorten a provider message to something safe to show (no stack, bounded). */
export function readableReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const firstLine = raw.split('\n')[0] ?? raw;
  return firstLine.length > 300 ? `${firstLine.slice(0, 297)}...` : firstLine;
}
