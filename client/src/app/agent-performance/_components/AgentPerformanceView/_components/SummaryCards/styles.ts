import type { CSSProperties } from "react";

export const s = {
  note: { display: "block", marginTop: 4, fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  agentName: {
    display: "inline-block",
    maxWidth: 220,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontSize: 18,
  } satisfies CSSProperties,
  line: { position: "relative", marginTop: 6 } satisfies CSSProperties,
  visuallyHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
  } satisfies CSSProperties,
} as const;
