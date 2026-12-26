import type { CSSProperties } from "react";

export const s = {
  root: { display: "flex", flexDirection: "column", gap: 12 } satisfies CSSProperties,
  fieldset: { border: 0, margin: 0, padding: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  legend: { fontSize: 12, fontWeight: 600, color: "var(--text-muted)", padding: 0, marginBottom: 8 } satisfies CSSProperties,
  row: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 } satisfies CSSProperties,
  estimate: { fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" } satisfies CSSProperties,
  total: { fontSize: 12, color: "var(--text-secondary)", margin: 0 } satisfies CSSProperties,
  hint: { fontSize: 12, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
  error: { fontSize: 12, color: "var(--err)", margin: 0 } satisfies CSSProperties,
} as const;
