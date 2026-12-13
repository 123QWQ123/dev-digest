import type { EvalCaseFieldErrors } from "@devdigest/shared";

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
