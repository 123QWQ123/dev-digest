import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexDirection: "column", gap: 6 } satisfies CSSProperties,
  /** Visually hidden, still announced: the polite status region. */
  live: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
  } satisfies CSSProperties,
  alert: { fontSize: 12, color: "var(--crit)", margin: 0 } satisfies CSSProperties,
} as const;
