import type { CSSProperties } from "react";

export const s = {
  form: { display: "flex", flexDirection: "column", gap: 12, padding: "16px 24px" } satisfies CSSProperties,
  result: { display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" } satisfies CSSProperties,
  runOnSave: { display: "flex", gap: 8, alignItems: "center", fontSize: 13 } satisfies CSSProperties,
  lines: { display: "flex", gap: 10 } satisfies CSSProperties,
  select: {
    padding: "10px 12px",
    borderRadius: 7,
    border: "1px solid var(--border-strong)",
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  error: { color: "var(--danger, #e5484d)", fontSize: 13 } satisfies CSSProperties,
  footer: { display: "flex", gap: 8, justifyContent: "flex-end" } satisfies CSSProperties,
} as const;
