import type { CSSProperties } from "react";

export const s = {
  wrap: { maxWidth: 980 } satisfies CSSProperties,
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 12,
  } satisfies CSSProperties,
  loading: { display: "flex", flexDirection: "column", gap: 12 } satisfies CSSProperties,
  history: { marginTop: 12 } satisfies CSSProperties,
  sub: { fontSize: 12, color: "var(--text-muted)", marginTop: 8 } satisfies CSSProperties,
  trend: { display: "flex", flexDirection: "column", gap: 6, paddingTop: 8 } satisfies CSSProperties,
} as const;
