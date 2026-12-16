import type { CSSProperties } from "react";

export const s = {
  root: { display: "flex", flexDirection: "column", gap: 12 } satisfies CSSProperties,
  head: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 } satisfies CSSProperties,
  title: { fontSize: 16, fontWeight: 700, margin: 0 } satisfies CSSProperties,
  switch: { display: "flex", alignItems: "center", gap: 8, fontSize: 13 } satisfies CSSProperties,
  muted: { fontSize: 13, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  group: { display: "flex", flexDirection: "column", gap: 6, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg-surface)", minWidth: 0 } satisfies CSSProperties,
  loc: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  groupTitle: { fontSize: 14, fontWeight: 600 } satisfies CSSProperties,
  takes: { display: "flex", flexWrap: "wrap", gap: 12, fontSize: 13, margin: 0, padding: 0, listStyle: "none" } satisfies CSSProperties,
  take: { display: "flex", alignItems: "center", gap: 6 } satisfies CSSProperties,
} as const;
