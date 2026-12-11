import type { CSSProperties } from "react";

export const s = {
  pane: {
    flex: "3 1 420px",
    minWidth: 0,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
  } satisfies CSSProperties,
  fileName: {
    fontSize: 14,
    fontWeight: 700,
    color: "var(--text-primary)",
    wordBreak: "break-all",
  } satisfies CSSProperties,
  body: { display: "flex", flexDirection: "column", gap: 12 } satisfies CSSProperties,
  draftRow: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" } satisfies CSSProperties,
  status: { fontSize: 12.5, color: "var(--text-muted)" } satisfies CSSProperties,
  error: { margin: 0, fontSize: 13, color: "var(--crit)" } satisfies CSSProperties,
  prose: { fontSize: 14 } satisfies CSSProperties,
  skeletons: { display: "flex", flexDirection: "column", gap: 10 } satisfies CSSProperties,
} as const;
