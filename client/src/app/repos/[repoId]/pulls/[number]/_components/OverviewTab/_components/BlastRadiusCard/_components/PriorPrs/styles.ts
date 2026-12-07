import type { CSSProperties } from "react";

export const s = {
  toggle: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "transparent",
    border: "none",
    padding: 0,
    cursor: "pointer",
    fontSize: 12.5,
    fontWeight: 600,
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  chevron: (open: boolean): CSSProperties => ({ transform: open ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform 120ms" }),
  body: { marginTop: 10, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  item: { display: "flex", flexDirection: "column", gap: 2, fontSize: 13 } satisfies CSSProperties,
  meta: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  message: { marginTop: 10, fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
  error: { marginTop: 10, fontSize: 13, color: "var(--crit)" } satisfies CSSProperties,
} as const;
