import type { CSSProperties } from "react";

export const s = {
  wrap: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    padding: "10px 14px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--crit-bg)",
  } satisfies CSSProperties,
  text: { fontSize: 13, color: "var(--crit)" } satisfies CSSProperties,
} as const;
