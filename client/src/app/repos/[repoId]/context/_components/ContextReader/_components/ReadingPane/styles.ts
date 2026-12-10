import type { CSSProperties } from "react";

export const s = {
  pane: {
    flex: "3 1 420px",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    border: "1px solid var(--border)",
    borderRadius: 10,
    background: "var(--bg-elevated)",
    padding: 14,
  } satisfies CSSProperties,
  draftRow: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" } satisfies CSSProperties,
  body: { fontSize: 14, maxHeight: "60vh", overflowY: "auto" } satisfies CSSProperties,
  skeletons: { display: "flex", flexDirection: "column", gap: 10 } satisfies CSSProperties,
} as const;
