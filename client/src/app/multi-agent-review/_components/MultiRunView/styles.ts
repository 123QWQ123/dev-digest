import type { CSSProperties } from "react";

export const s = {
  header: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" } satisfies CSSProperties,
  headerText: { display: "flex", flexDirection: "column", gap: 4, minWidth: 0 } satisfies CSSProperties,
  prLine: { fontSize: 15, fontWeight: 600, margin: 0 } satisfies CSSProperties,
  meta: { fontSize: 13, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
  skeletons: { display: "flex", gap: 12 } satisfies CSSProperties,
} as const;
