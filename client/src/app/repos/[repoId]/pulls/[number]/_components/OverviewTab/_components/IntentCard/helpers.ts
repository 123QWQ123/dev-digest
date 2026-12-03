import type { IntentSource, PrIntent } from "@devdigest/shared";

/** Confidence → badge colors (always shown with a text label, never color alone). */
export function confidenceColors(c: PrIntent["confidence"]): { color: string; bg: string } {
  if (c === "high") return { color: "var(--ok)", bg: "var(--ok-bg)" };
  if (c === "medium") return { color: "var(--warn)", bg: "var(--warn-bg)" };
  return { color: "var(--text-muted)", bg: "var(--bg-hover)" };
}

/** Message key (under `intent.`) for the confidence badge's level label. */
export const CONFIDENCE_LABEL_KEY = {
  high: "confidenceHigh",
  medium: "confidenceMedium",
  low: "confidenceLow",
} as const satisfies Record<PrIntent["confidence"], string>;

/** Message key (under `intent.`) for a source's chip label. */
export const SOURCE_LABEL_KEY = {
  title: "sourceTitle",
  description: "sourceDescription",
  issue: "sourceIssue",
  plan: "sourcePlan",
  spec: "sourceSpec",
  commits: "sourceCommits",
  outline: "sourceOutline",
  external: "sourceExternal",
} as const satisfies Record<IntentSource["kind"], string>;

/** Message key (under `intent.`) for a non-`used` source status suffix; `used` has none. */
export const SOURCE_STATUS_KEY = {
  used: null,
  truncated: "truncated",
  unresolved: "unresolved",
} as const satisfies Record<IntentSource["status"], string | null>;

/** The `{ref}` value for a chip label (empty for ref-less sources). */
export function sourceRef(s: IntentSource): string {
  return s.ref ?? "";
}

/** `llm_key_missing` carries `details.provider`; anything else → null. */
export function missingKeyProvider(details: unknown): string | null {
  if (typeof details === "object" && details !== null && "provider" in details) {
    const p = (details as { provider: unknown }).provider;
    return typeof p === "string" && p.length > 0 ? p : null;
  }
  return null;
}
