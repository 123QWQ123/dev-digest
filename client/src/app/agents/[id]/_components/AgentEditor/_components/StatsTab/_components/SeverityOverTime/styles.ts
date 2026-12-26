import type { CSSProperties } from "react";

const cell: CSSProperties = { padding: "4px 8px", textAlign: "right", borderBottom: "1px solid var(--border)" };

export const s = {
  chart: { display: "flex", alignItems: "flex-end", gap: 6, height: 96 } satisfies CSSProperties,
  column: {
    flex: 1,
    height: "100%",
    display: "flex",
    flexDirection: "column-reverse",
  } satisfies CSSProperties,
  segment: (color: string, share: number): CSSProperties => ({ height: `${share * 100}%`, background: color }),
  legend: { display: "flex", flexWrap: "wrap", gap: 12, margin: "8px 0", fontSize: 12 } satisfies CSSProperties,
  legendItem: { display: "flex", alignItems: "center", gap: 6 } satisfies CSSProperties,
  swatch: (color: string): CSSProperties => ({ width: 10, height: 10, borderRadius: 2, background: color }),
  scroll: { overflowX: "auto" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12 } satisfies CSSProperties,
  th: { ...cell, color: "var(--text-muted)", fontWeight: 500 } satisfies CSSProperties,
  td: cell,
  rowHead: { ...cell, textAlign: "left", fontWeight: 500, whiteSpace: "nowrap" } satisfies CSSProperties,
} as const;
