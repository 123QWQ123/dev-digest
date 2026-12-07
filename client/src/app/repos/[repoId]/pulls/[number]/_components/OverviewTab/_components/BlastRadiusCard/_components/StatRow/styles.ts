import type { CSSProperties } from "react";

export const s = {
  row: { display: "flex", flexWrap: "wrap", gap: 18, margin: 0 } satisfies CSSProperties,
  item: { display: "flex", alignItems: "baseline", gap: 6 } satisfies CSSProperties,
  value: { fontSize: 18, fontWeight: 700, color: "var(--text-primary)", margin: 0 } satisfies CSSProperties,
  label: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
