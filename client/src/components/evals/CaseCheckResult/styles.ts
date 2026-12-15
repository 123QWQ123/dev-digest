import type { CSSProperties } from "react";

export const s = {
  line: { display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, wordBreak: "break-word" } satisfies CSSProperties,
  passed: { color: "var(--success, #2e9d6a)", fontWeight: 500 } satisfies CSSProperties,
  failed: { color: "var(--danger, #e5484d)", fontWeight: 500 } satisfies CSSProperties,
  muted: { color: "var(--text-muted)" } satisfies CSSProperties,
  reason: { fontSize: 12.5, color: "var(--danger, #e5484d)", wordBreak: "break-word" } satisfies CSSProperties,
} as const;
