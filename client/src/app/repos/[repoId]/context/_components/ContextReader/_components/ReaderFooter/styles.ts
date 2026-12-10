import type { CSSProperties } from "react";

export const s = {
  footer: {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
    fontSize: 12,
    color: "var(--text-muted)",
    marginTop: 14,
  } satisfies CSSProperties,
  refreshed: { position: "relative", display: "inline-block", cursor: "help" } satisfies CSSProperties,
  tip: {
    position: "absolute",
    bottom: "100%",
    left: 0,
    marginBottom: 4,
    padding: "4px 8px",
    borderRadius: 6,
    border: "1px solid var(--border-strong)",
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
    whiteSpace: "nowrap",
    zIndex: 5,
  } satisfies CSSProperties,
} as const;
