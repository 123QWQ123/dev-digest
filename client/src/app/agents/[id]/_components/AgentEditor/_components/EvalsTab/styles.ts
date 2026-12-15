import type { CSSProperties } from "react";

export const s = {
  wrap: { maxWidth: 980, display: "flex", flexDirection: "column", gap: 20 } satisfies CSSProperties,
  controls: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" } satisfies CSSProperties,
  trials: { display: "flex", gap: 6, alignItems: "center", fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
  select: {
    padding: "6px 8px",
    borderRadius: 6,
    border: "1px solid var(--border-strong)",
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  status: { fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--danger, #e5484d)" } satisfies CSSProperties,
  heading: { fontSize: 14, fontWeight: 600, margin: "0 0 8px" } satisfies CSSProperties,
  headingRow: { display: "flex", justifyContent: "space-between", alignItems: "center" } satisfies CSSProperties,
  link: { fontSize: 13, color: "var(--accent, inherit)" } satisfies CSSProperties,
} as const;
