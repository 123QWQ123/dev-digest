import type { EvalCaseKind, EvalCaseStatus } from '@devdigest/shared';

/** The user-editable part of a case that defines what a run measures. */
export interface CaseState {
  name: string;
  kind: EvalCaseKind;
  status: EvalCaseStatus;
  file: string;
  start_line: number;
  end_line: number;
  notes: string | null;
}

const sameContent = (a: CaseState, b: CaseState): boolean =>
  a.name === b.name &&
  a.kind === b.kind &&
  a.file === b.file &&
  a.start_line === b.start_line &&
  a.end_line === b.end_line &&
  a.notes === b.notes;

/**
 * Does this case mutation change the SET of confirmed cases (AC-13)?
 * `before = null` is a create, `after = null` a delete. Draft-only changes
 * never count — drafts are not part of any run's dataset.
 */
export function changesConfirmedSet(before: CaseState | null, after: CaseState | null): boolean {
  const wasIn = before?.status === 'confirmed';
  const isIn = after?.status === 'confirmed';
  if (wasIn !== isIn) return true;
  if (!wasIn || !before || !after) return false;
  return !sameContent(before, after);
}
