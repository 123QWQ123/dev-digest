import type { UnifiedDiff, EvalCaseFieldErrors } from '@devdigest/shared';

export interface CaseEditorFields {
  name: string;
  file: string;
  start_line: number;
  end_line: number;
}

/** Strip a leading git `a/` / `b/` prefix. */
const bare = (p: string): string => p.replace(/^[ab]\//, '');

/**
 * Semantic validation of a Case Editor payload against its parsed diff (AC-9).
 * Shape/limits are already enforced by the route's zod schema. Returns the
 * errors per field; an empty object means valid.
 */
export function validateCaseEditorInput(
  input: CaseEditorFields,
  parsed: Pick<UnifiedDiff, 'files'>,
): EvalCaseFieldErrors {
  const errors: EvalCaseFieldErrors = {};
  if (input.name.trim().length === 0) errors.name = 'Name is required';
  if (parsed.files.length === 0) {
    errors.diff = 'This is not a unified diff';
  } else if (!parsed.files.some((f) => bare(f.path) === bare(input.file))) {
    errors.file = 'File is not part of the diff';
  }
  if (input.start_line > input.end_line) {
    errors.lines = 'Start line must not be after end line';
  }
  return errors;
}
