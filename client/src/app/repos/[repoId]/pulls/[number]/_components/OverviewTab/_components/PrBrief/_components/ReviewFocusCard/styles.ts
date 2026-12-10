import type { CSSProperties } from "react";

export const s = {
  card: {
    border: "1px solid var(--border)",
    borderRadius: 10,
    background: "var(--bg-elevated)",
    padding: 18,
  } satisfies CSSProperties,
  list: { listStyle: "disc", margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  item: {
    border: "none",
    background: "none",
    padding: 0,
    textAlign: "left",
    cursor: "pointer",
    fontSize: 13.5,
    lineHeight: 1.5,
    color: "var(--text-secondary)",
    font: "inherit",
  } satisfies CSSProperties,
  file: { color: "var(--accent-text)" } satisfies CSSProperties,
  notice: { marginTop: 10, fontSize: 12.5, color: "var(--text-muted)" } satisfies CSSProperties,
  empty: { fontSize: 13, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
