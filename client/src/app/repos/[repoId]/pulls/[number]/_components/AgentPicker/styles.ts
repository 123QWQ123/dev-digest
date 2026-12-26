import type { CSSProperties } from "react";

export const s = {
  root: { position: "relative" } satisfies CSSProperties,
  panel: {
    position: "absolute",
    top: "calc(100% + 6px)",
    right: 0,
    zIndex: 20,
    width: 340,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    padding: 14,
    background: "var(--bg-primary)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
  } satisfies CSSProperties,
  configure: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
