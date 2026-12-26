import type { CSSProperties } from "react";

export const s = {
  row: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } satisfies CSSProperties,
  radios: { display: "flex", flexDirection: "column", gap: 8, fontSize: 14 } satisfies CSSProperties,
  radio: { display: "flex", gap: 8, alignItems: "center" } satisfies CSSProperties,
  secrets: { margin: 0, paddingLeft: 18, fontSize: 13, display: "flex", flexDirection: "column", gap: 4 } satisfies CSSProperties,
  muted: { color: "var(--text-secondary)" } satisfies CSSProperties,
  note: { fontSize: 12, color: "var(--text-muted)", marginTop: 8 } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--crit)" } satisfies CSSProperties,
} as const;
