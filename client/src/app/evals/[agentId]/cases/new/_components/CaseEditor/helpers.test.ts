import { describe, it, expect } from "vitest";
import { INITIAL_CASE_EDITOR, caseCreateBody, caseEditorReducer } from "./helpers";

describe("caseEditorReducer", () => {
  it("AC-9: a rejected submit keeps the typed values, shows the field errors and counts the attempt", () => {
    const typed = caseEditorReducer(INITIAL_CASE_EDITOR, { type: "edit", values: { name: "Case", start: "5", end: "2" } });
    const rejected = caseEditorReducer(caseEditorReducer(typed, { type: "submit" }), {
      type: "rejected",
      errors: { lines: "start_line must be <= end_line" },
    });
    // What the user typed survives the 400.
    expect(rejected.values).toMatchObject({ name: "Case", start: "5", end: "2" });
    // The server's field error is shown and the attempt counter moves (focus runs again).
    expect(rejected.errors).toEqual({ lines: "start_line must be <= end_line" });
    expect(rejected.attempt).toBe(1);
  });

  it("AC-9: a new submit clears the previous field errors", () => {
    const withError = { ...INITIAL_CASE_EDITOR, errors: { name: "Required" } };
    // Errors from the last attempt disappear while the next request runs.
    expect(caseEditorReducer(withError, { type: "submit" }).errors).toEqual({});
  });
});

describe("caseCreateBody", () => {
  it("AC-8: line numbers are sent as numbers and a blank note as null", () => {
    const body = caseCreateBody({ ...INITIAL_CASE_EDITOR.values, start: "3", end: "4", notes: "   " });
    // The API takes integers for the range and null for "no note".
    expect(body).toMatchObject({ start_line: 3, end_line: 4, notes: null });
  });
});
