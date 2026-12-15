import type { CSSProperties } from "react";

export const s = {
  body: { display: "flex", flexDirection: "column", gap: 10, fontSize: 13, padding: "16px 24px" } satisfies CSSProperties,
  row: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "baseline" } satisfies CSSProperties,
  label: { color: "var(--text-muted)", minWidth: 90 } satisfies CSSProperties,
  value: { fontWeight: 500, wordBreak: "break-word" } satisfies CSSProperties,
  diff: {
    margin: 0,
    padding: 10,
    maxHeight: 260,
    overflow: "auto",
    background: "var(--bg-sunken)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    fontSize: 12,
    whiteSpace: "pre",
  } satisfies CSSProperties,
  runOnSave: { display: "flex", gap: 8, alignItems: "center" } satisfies CSSProperties,
  runBlock: { display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" } satisfies CSSProperties,
  error: { color: "var(--danger, #e5484d)", display: "flex", gap: 10, alignItems: "center" } satisfies CSSProperties,
  footer: { display: "flex", gap: 8, justifyContent: "flex-end" } satisfies CSSProperties,
} as const;
