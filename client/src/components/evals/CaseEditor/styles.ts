import type { CSSProperties } from "react";

export const s = {
  form: { display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 } satisfies CSSProperties,
  label: { fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: 6 } satisfies CSSProperties,
  textarea: {
    width: "100%",
    minHeight: 200,
    padding: 10,
    fontSize: 12.5,
    borderRadius: 7,
    border: "1px solid var(--border-strong)",
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  select: {
    padding: "8px 10px",
    borderRadius: 7,
    border: "1px solid var(--border-strong)",
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  row: { display: "flex", gap: 12, flexWrap: "wrap" } satisfies CSSProperties,
  field: { flex: 1, minWidth: 220 } satisfies CSSProperties,
  error: { fontSize: 12.5, color: "var(--danger, #e5484d)", marginTop: 4 } satisfies CSSProperties,
  hint: { fontSize: 12, color: "var(--text-muted)", marginTop: 4 } satisfies CSSProperties,
  runOnSave: { display: "flex", gap: 8, alignItems: "center", fontSize: 13 } satisfies CSSProperties,
  actions: { display: "flex", gap: 10 } satisfies CSSProperties,
} as const;
