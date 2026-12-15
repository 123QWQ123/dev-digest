import type { CSSProperties } from "react";

export const s = {
  page: { padding: 28, maxWidth: 1100, display: "flex", flexDirection: "column", gap: 20 } satisfies CSSProperties,
  header: { display: "flex", alignItems: "center", gap: 12 } satisfies CSSProperties,
  h1: { fontSize: 20, fontWeight: 700, margin: 0, flex: 1 } satisfies CSSProperties,
  link: { fontSize: 13, color: "var(--accent, inherit)" } satisfies CSSProperties,
  heading: { fontSize: 14, fontWeight: 600, margin: "0 0 8px" } satisfies CSSProperties,
  banner: {
    fontSize: 13,
    padding: "8px 12px",
    borderRadius: 6,
    border: "1px solid var(--danger, #e5484d)",
    color: "var(--text-primary)",
  } satisfies CSSProperties,
} as const;
