import type { CSSProperties } from "react";

const cell: CSSProperties = {
  padding: "8px 10px",
  textAlign: "left",
  whiteSpace: "nowrap",
  borderBottom: "1px solid var(--border)",
};

export const s = {
  scroll: { overflowX: "auto" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 } satisfies CSSProperties,
  th: { ...cell, color: "var(--text-muted)", fontWeight: 500 } satisfies CSSProperties,
  td: cell,
  link: { color: "var(--accent)" } satisfies CSSProperties,
  more: { marginTop: 10 } satisfies CSSProperties,
  error: { display: "flex", alignItems: "center", gap: 10, marginTop: 10, color: "var(--crit)" } satisfies CSSProperties,
  note: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
