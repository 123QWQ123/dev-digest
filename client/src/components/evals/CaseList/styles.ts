import type { CSSProperties } from "react";

export const s = {
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  row: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    padding: "10px 12px",
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
  } satisfies CSSProperties,
  main: { display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 } satisfies CSSProperties,
  name: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontWeight: 500, wordBreak: "break-word" } satisfies CSSProperties,
  meta: { fontSize: 12, color: "var(--text-muted)", wordBreak: "break-word" } satisfies CSSProperties,
  actions: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } satisfies CSSProperties,
  counter: { fontSize: 13, color: "var(--text-secondary)", marginBottom: 8 } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--danger, #e5484d)" } satisfies CSSProperties,
} as const;
