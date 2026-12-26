import type { CSSProperties } from "react";
import type { CiVerdict } from "@devdigest/shared";

/** Colour is only an extra: the verdict is always written out as text (AC-37). */
export const VERDICT_COLOR: Record<CiVerdict, string> = {
  no_findings: "var(--text-secondary)",
  passed: "var(--success, #30a46c)",
  blocked: "var(--crit)",
  no_result: "var(--text-muted)",
};

export const s = {
  scroll: { overflowX: "auto" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 } satisfies CSSProperties,
  th: { textAlign: "left", padding: "6px 10px", color: "var(--text-muted)", fontWeight: 500, whiteSpace: "nowrap", borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  td: { padding: "8px 10px", whiteSpace: "nowrap", borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  muted: { color: "var(--text-muted)" } satisfies CSSProperties,
  provenance: { display: "block", fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--font-mono, monospace)" } satisfies CSSProperties,
  verdict: (v: CiVerdict) => ({ fontWeight: 600, color: VERDICT_COLOR[v] }) satisfies CSSProperties,
} as const;
