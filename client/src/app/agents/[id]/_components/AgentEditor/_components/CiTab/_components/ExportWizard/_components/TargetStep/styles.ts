import type { CSSProperties } from "react";

export const s = {
  cards: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12, marginBottom: 20 } satisfies CSSProperties,
  card: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 8,
    border: "1px solid var(--accent)",
    cursor: "default",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    textAlign: "left",
  } satisfies CSSProperties,
  desc: { fontSize: 12, color: "var(--text-secondary)" } satisfies CSSProperties,
} as const;
