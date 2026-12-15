import type { EvalCaseFieldErrors, EvalCaseKind } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { FIELD_ORDER } from "./constants";

/** File paths named by a unified diff (`+++ b/path`, `diff --git a/x b/path`) — a hint only, the server validates. */
export function parseDiffPaths(diff: string): string[] {
  const out = new Set<string>();
  for (const line of diff.split("\n")) {
    const m = /^\+\+\+ (?:b\/)?(.+?)\s*$/.exec(line) ?? /^diff --git a\/.+ b\/(.+?)\s*$/.exec(line);
    const path = m?.[1];
    if (path && path !== "/dev/null") out.add(path);
  }
  return [...out];
}

/** Reads `details.fields` of a 400 from `POST /agents/:id/eval-cases`. */
export function fieldErrorsOf(details: unknown): EvalCaseFieldErrors {
  if (typeof details !== "object" || details === null || !("fields" in details)) return {};
  const f = (details as { fields: unknown }).fields;
  if (typeof f !== "object" || f === null) return {};
  const out: EvalCaseFieldErrors = {};
  for (const k of ["name", "diff", "file", "lines"] as const) {
    const v = (f as Record<string, unknown>)[k];
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/** What the user typed; line numbers stay strings until submit. */
export interface CaseFormValues {
  name: string;
  diff: string;
  kind: EvalCaseKind;
  file: string;
  start: string;
  end: string;
  notes: string;
}

export interface CaseEditorState {
  values: CaseFormValues;
  errors: EvalCaseFieldErrors;
  /** Bumped on every rejected submit, so focus moves again even when the errors are the same. */
  attempt: number;
}

export type CaseEditorAction =
  | { type: "edit"; values: Partial<CaseFormValues> }
  | { type: "submit" }
  | { type: "rejected"; errors: EvalCaseFieldErrors };

/** The form keeps the typed values on a rejected submit and shows the server's field errors. */
export function caseEditorReducer(state: CaseEditorState, action: CaseEditorAction): CaseEditorState {
  switch (action.type) {
    case "edit":
      return { ...state, values: { ...state.values, ...action.values } };
    case "submit":
      return { ...state, errors: {} };
    case "rejected":
      return { ...state, errors: action.errors, attempt: state.attempt + 1 };
  }
}

/** The request body of `POST /agents/:id/eval-cases`; a blank note is sent as null. */
export function caseCreateBody(v: CaseFormValues) {
  return {
    name: v.name,
    diff: v.diff,
    kind: v.kind,
    file: v.file,
    start_line: Number(v.start),
    end_line: Number(v.end),
    notes: v.notes.trim() === "" ? null : v.notes,
  };
}

/** aria props of an input whose field has a server error, so the message is read with the field. */
export function describedBy(errors: EvalCaseFieldErrors, field: keyof EvalCaseFieldErrors) {
  return errors[field] ? { "aria-describedby": `case-${field}-error`, "aria-invalid": true } : {};
}

/** The generic message under the form: only when no field error explains the failure. */
export function genericError(error: unknown, errors: EvalCaseFieldErrors, fallback: string): string | null {
  if (!error || FIELD_ORDER.some((f) => errors[f])) return null;
  return error instanceof ApiError ? error.message : fallback;
}
