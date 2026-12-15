import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/api-error";
import { INITIAL_CASE_EDITOR } from "./constants";
import { caseCreateBody, caseEditorReducer, fieldErrorsOf, genericError, parseDiffPaths } from "./helpers";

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

describe("parseDiffPaths", () => {
  it("AC-8: suggests the paths a diff names, from +++ and diff --git headers, without /dev/null", () => {
    const diff = [
      "diff --git a/src/old.ts b/src/moved.ts",
      "--- a/src/gone.ts",
      "+++ /dev/null",
      "+++ b/src/a.ts",
      "+++ src/a.ts",
    ].join("\n");
    // Each path once, in diff order; a deleted file (/dev/null) is never suggested.
    expect(parseDiffPaths(diff)).toEqual(["src/moved.ts", "src/a.ts"]);
  });
});

describe("fieldErrorsOf", () => {
  it("AC-9: reads the per-field messages of a 400 and ignores anything else", () => {
    // Known fields with string messages are kept; unknown keys and non-strings are dropped.
    expect(fieldErrorsOf({ fields: { name: "Required", lines: 3, extra: "x" } })).toEqual({ name: "Required" });
  });

  it("AC-9: a 400 without field details shows no field errors", () => {
    // Malformed or missing details never crash the form.
    expect(fieldErrorsOf(null)).toEqual({});
    expect(fieldErrorsOf({ message: "bad" })).toEqual({});
    expect(fieldErrorsOf({ fields: "oops" })).toEqual({});
  });
});

describe("genericError", () => {
  it("AC-9: a field error explains the failure, so no generic message is shown", () => {
    // The field message is enough; a second, generic one would repeat it.
    expect(genericError(new ApiError("bad", 400), { name: "Required" }, "Could not save")).toBeNull();
  });

  it("AC-9: without field errors the server message is shown, or the fallback for a network failure", () => {
    // The API's own message is more specific than the fallback.
    expect(genericError(new ApiError("Database down", 500), {}, "Could not save")).toBe("Database down");
    expect(genericError(new Error("offline"), {}, "Could not save")).toBe("Could not save");
  });
});
