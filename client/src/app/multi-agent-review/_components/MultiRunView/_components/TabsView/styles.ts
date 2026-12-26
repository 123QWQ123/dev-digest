import type { CSSProperties } from "react";

export const s = {
  body: { display: "flex", flexDirection: "column", gap: 12, paddingTop: 12 } satisfies CSSProperties,
  meta: { display: "flex", alignItems: "center", gap: 12, fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
  summary: { fontSize: 14, margin: 0, overflowWrap: "anywhere" } satisfies CSSProperties,
  muted: { fontSize: 13, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--err)", margin: 0 } satisfies CSSProperties,
  list: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
} as const;
