import type { CSSProperties } from "react";

export const s = {
  stack: { display: "flex", flexDirection: "column", gap: 12 } satisfies CSSProperties,
  empty: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    alignItems: "flex-start",
    padding: 18,
    borderRadius: 10,
    border: "1px solid var(--border)",
    background: "var(--bg-elevated)",
  } satisfies CSSProperties,
  emptyTitle: { fontSize: 14, fontWeight: 600, color: "var(--text-primary)" } satisfies CSSProperties,
  emptyHint: { fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
  live: { fontSize: 12.5, color: "var(--text-muted)", minHeight: 0 } satisfies CSSProperties,
} as const;
