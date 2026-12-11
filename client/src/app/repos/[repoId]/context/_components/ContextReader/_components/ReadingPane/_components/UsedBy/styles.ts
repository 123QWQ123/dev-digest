import type { CSSProperties } from "react";

export const s = {
  wrap: {
    display: "inline-flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    fontSize: 12.5,
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  name: { color: "var(--text-primary)" } satisfies CSSProperties,
  none: { color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
