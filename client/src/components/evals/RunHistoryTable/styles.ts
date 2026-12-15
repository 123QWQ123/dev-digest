import type { CSSProperties } from "react";

export const s = {
  scroll: { overflowX: "auto" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 } satisfies CSSProperties,
  th: {
    textAlign: "left",
    padding: "6px 10px",
    color: "var(--text-muted)",
    fontWeight: 500,
    whiteSpace: "nowrap",
    borderBottom: "1px solid var(--border)",
  } satisfies CSSProperties,
  td: { padding: "8px 10px", whiteSpace: "nowrap", borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  compareBar: { display: "flex", alignItems: "center", gap: 10, marginBottom: 8 } satisfies CSSProperties,
  reason: { display: "block", whiteSpace: "normal", color: "var(--text-muted)", maxWidth: 260 } satisfies CSSProperties,
} as const;
