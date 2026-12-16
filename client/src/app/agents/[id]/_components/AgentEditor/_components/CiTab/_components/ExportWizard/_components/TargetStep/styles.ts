import type { CSSProperties } from "react";

export const s = {
  cards: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12, marginBottom: 20 } satisfies CSSProperties,
  card: (enabled: boolean): CSSProperties => ({
    display: "flex",
    flexDirection: "column",
    gap: 6,
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 8,
    border: `1px solid ${enabled ? "var(--accent)" : "var(--border)"}`,
    opacity: enabled ? 1 : 0.6,
    cursor: enabled ? "default" : "not-allowed",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    textAlign: "left",
  }),
  desc: { fontSize: 12, color: "var(--text-secondary)" } satisfies CSSProperties,
} as const;
