import type { CSSProperties } from "react";

export const s = {
  dialog: { outline: "none" } satisfies CSSProperties,
  stepsBar: { padding: "14px 24px", borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  srOnly: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
  } satisfies CSSProperties,
  body: { padding: 24, minHeight: 280 } satisfies CSSProperties,
  footer: { display: "flex", gap: 8, justifyContent: "flex-end" } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--crit)", marginTop: 8 } satisfies CSSProperties,
} as const;
