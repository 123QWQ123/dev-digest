import type { CSSProperties } from "react";

export const s = {
  bar: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 } satisfies CSSProperties,
  path: { fontSize: 13, wordBreak: "break-all", flex: "1 1 200px" } satisfies CSSProperties,
  tokens: { fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" } satisfies CSSProperties,
  attached: { display: "flex", gap: 6, flexWrap: "wrap" } satisfies CSSProperties,
  none: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
