import type { CSSProperties } from "react";

export const s = {
  page: { padding: 28, maxWidth: 1200, display: "flex", flexDirection: "column", gap: 16 } satisfies CSSProperties,
  header: { display: "flex", alignItems: "flex-start", gap: 12 } satisfies CSSProperties,
  h1: { fontSize: 20, fontWeight: 700, margin: 0 } satisfies CSSProperties,
  subtitle: { fontSize: 13, color: "var(--text-secondary)", margin: "4px 0 0" } satisfies CSSProperties,
  right: { marginLeft: "auto" } satisfies CSSProperties,
  notices: { display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
  warning: { color: "var(--warn, #b7791f)" } satisfies CSSProperties,
} as const;
