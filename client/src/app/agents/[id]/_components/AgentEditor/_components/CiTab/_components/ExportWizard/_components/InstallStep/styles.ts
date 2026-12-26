import type { CSSProperties } from "react";

export const s = {
  cards: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 } satisfies CSSProperties,
  card: (active: boolean): CSSProperties => ({
    display: "flex",
    flexDirection: "column",
    gap: 6,
    padding: 14,
    borderRadius: 8,
    border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
    fontSize: 13,
    cursor: "pointer",
  }),
  body: { color: "var(--text-secondary)" } satisfies CSSProperties,
  result: { marginTop: 16, fontSize: 14 } satisfies CSSProperties,
  error: { marginTop: 16, fontSize: 13, color: "var(--crit)", display: "flex", gap: 12, alignItems: "center" } satisfies CSSProperties,
} as const;
