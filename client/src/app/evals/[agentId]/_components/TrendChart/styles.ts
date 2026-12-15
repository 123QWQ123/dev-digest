import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexDirection: "column", gap: 12 } satisfies CSSProperties,
  chart: { width: "100%", height: 220 } satisfies CSSProperties,
  points: { display: "flex", gap: 6, flexWrap: "wrap", listStyle: "none", padding: 0, margin: 0 } satisfies CSSProperties,
  point: (active: boolean): CSSProperties => ({
    fontSize: 12,
    padding: "4px 8px",
    borderRadius: 6,
    cursor: "pointer",
    border: "1px solid var(--border-strong)",
    background: active ? "var(--bg-elevated)" : "transparent",
    color: "var(--text-primary)",
  }),
  tooltip: {
    fontSize: 12.5,
    padding: "8px 12px",
    border: "1px solid var(--border-strong)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    display: "grid",
    gridTemplateColumns: "auto auto",
    gap: "2px 12px",
    margin: 0,
  } satisfies CSSProperties,
  dt: { color: "var(--text-muted)" } satisfies CSSProperties,
  dd: { margin: 0 } satisfies CSSProperties,
  scroll: { overflowX: "auto" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 } satisfies CSSProperties,
  th: { textAlign: "left", padding: "6px 10px", color: "var(--text-muted)", fontWeight: 500, borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  td: { padding: "6px 10px", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" } satisfies CSSProperties,
} as const;
