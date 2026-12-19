import type { CSSProperties } from "react";

export const s = {
  card: { flex: "0 0 280px", minWidth: 280, display: "flex", flexDirection: "column", gap: 10, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg-surface)" } satisfies CSSProperties,
  head: { display: "flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  headText: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 } satisfies CSSProperties,
  name: { fontSize: 14, fontWeight: 600 } satisfies CSSProperties,
  stats: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  noScore: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  error: { fontSize: 12, color: "var(--err)", margin: 0, overflowWrap: "anywhere" } satisfies CSSProperties,
  rows: { display: "flex", flexDirection: "column", gap: 8, flex: 1 } satisfies CSSProperties,
  row: { display: "flex", flexDirection: "column", gap: 2, fontSize: 13, minWidth: 0 } satisfies CSSProperties,
  rowTop: { display: "flex", alignItems: "center", gap: 6, minWidth: 0 } satisfies CSSProperties,
  rowLoc: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  empty: { fontSize: 12, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
  footer: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 } satisfies CSSProperties,
  count: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
