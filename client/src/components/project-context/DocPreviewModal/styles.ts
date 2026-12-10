import type { CSSProperties } from "react";

export const s = {
  body: { padding: "16px 24px", fontSize: 14 } satisfies CSSProperties,
  error: { color: "var(--crit)", fontSize: 13 } satisfies CSSProperties,
} as const;
