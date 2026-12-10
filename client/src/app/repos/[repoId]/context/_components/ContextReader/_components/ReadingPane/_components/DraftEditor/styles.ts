import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  label: { fontSize: 13, fontWeight: 600 } satisfies CSSProperties,
  notice: { fontSize: 12, color: "var(--text-secondary)", margin: 0 } satisfies CSSProperties,
  area: {
    width: "100%",
    minHeight: 280,
    maxHeight: "60vh",
    resize: "vertical",
    background: "var(--bg-surface)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    padding: 10,
    fontSize: 13,
    color: "var(--text-primary)",
  } satisfies CSSProperties,
} as const;
