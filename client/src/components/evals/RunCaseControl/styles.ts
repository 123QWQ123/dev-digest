import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" } satisfies CSSProperties,
  status: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  error: { fontSize: 12.5, color: "var(--danger, #e5484d)", wordBreak: "break-word" } satisfies CSSProperties,
} as const;
