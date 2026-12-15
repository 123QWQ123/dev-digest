import type { CaseEditorState } from "./helpers";

/** Form order, which decides the field that gets focus after a failed submit. */
export const FIELD_ORDER = ["name", "diff", "file", "lines"] as const;
export const FIELD_ELEMENT: Record<(typeof FIELD_ORDER)[number], string> = {
  name: "case-name",
  diff: "case-diff",
  file: "case-file",
  lines: "case-start",
};

/** An empty form: one-line range, the case must be found. */
export const INITIAL_CASE_EDITOR: CaseEditorState = {
  values: { name: "", diff: "", kind: "must_find", file: "", start: "1", end: "1", notes: "" },
  errors: {},
  attempt: 0,
};
