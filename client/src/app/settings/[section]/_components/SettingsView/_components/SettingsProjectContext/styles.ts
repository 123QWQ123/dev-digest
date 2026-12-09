import type { CSSProperties } from "react";

export const s = {
  wrap: { maxWidth: 640 } satisfies CSSProperties,
  row: { display: "flex", gap: 10, alignItems: "center", marginTop: 8 } satisfies CSSProperties,
  label: { display: "block", fontSize: 13, fontWeight: 600, marginTop: 16 } satisfies CSSProperties,
  input: {
    width: 160,
    background: "var(--bg-elevated)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    padding: "7px 10px",
    fontSize: 14,
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  hint: { fontSize: 12, color: "var(--text-muted)", marginTop: 6 } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--crit)", marginTop: 6 } satisfies CSSProperties,
  saved: { fontSize: 13, color: "var(--ok)", marginTop: 6 } satisfies CSSProperties,
} as const;
