import type { EvalCaseFieldErrors, EvalCaseKind } from "@devdigest/shared";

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

/** Form order, which decides the field that gets focus after a failed submit. */
export const FIELD_ORDER = ["name", "diff", "file", "lines"] as const;
export const FIELD_ELEMENT: Record<(typeof FIELD_ORDER)[number], string> = {
  name: "case-name",
  diff: "case-diff",
  file: "case-file",
  lines: "case-start",
};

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

export const INITIAL_CASE_EDITOR: CaseEditorState = {
  values: { name: "", diff: "", kind: "must_find", file: "", start: "1", end: "1", notes: "" },
  errors: {},
  attempt: 0,
};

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
