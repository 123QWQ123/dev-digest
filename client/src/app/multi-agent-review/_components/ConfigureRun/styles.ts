import type { CSSProperties } from "react";

export const s = {
  root: { display: "flex", flexDirection: "column", gap: 4, maxWidth: 520 } satisfies CSSProperties,
  error: { fontSize: 12, color: "var(--err)", margin: 0 } satisfies CSSProperties,
} as const;
