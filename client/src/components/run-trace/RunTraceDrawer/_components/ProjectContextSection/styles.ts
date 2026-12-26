import type { CSSProperties } from "react";

export const s = {
  wrap: {
    borderRadius: 6,
    border: "1px solid var(--border)",
    marginBottom: 8,
    overflow: "hidden",
  } satisfies CSSProperties,
  title: { fontSize: 13, fontWeight: 600, padding: "8px 12px", margin: 0 } satisfies CSSProperties,
  row: { borderTop: "1px solid var(--border)" } satisfies CSSProperties,
  rowHead: { display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", fontSize: 12 } satisfies CSSProperties,
  path: { flex: 1, minWidth: 0, wordBreak: "break-all", color: "var(--text-primary)" } satisfies CSSProperties,
  meta: { color: "var(--text-muted)", whiteSpace: "nowrap" } satisfies CSSProperties,
  toggle: {
    background: "none",
    border: "none",
    padding: 0,
    fontSize: 12,
    color: "var(--accent)",
    cursor: "pointer",
  } satisfies CSSProperties,
  pre: {
    margin: 0,
    padding: "12px 14px",
    fontSize: 12,
    lineHeight: 1.55,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    maxHeight: 360,
    overflow: "auto",
    background: "var(--bg-surface)",
    borderTop: "1px solid var(--border)",
  } satisfies CSSProperties,
} as const;
