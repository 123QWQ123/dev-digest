import type { CSSProperties } from "react";

export const s = {
  list: { display: "flex", gap: 4, borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  /** Longhands only: the active underline toggles on rerender. */
  tab: (active: boolean, disabled: boolean): CSSProperties => ({
    minHeight: 28,
    padding: "6px 12px",
    background: "none",
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: active ? "var(--accent)" : "transparent",
    fontSize: 13,
    fontWeight: active ? 700 : 500,
    color: disabled ? "var(--text-muted)" : "var(--text-primary)",
    cursor: disabled ? "not-allowed" : "pointer",
  }),
  panel: { paddingTop: 12 } satisfies CSSProperties,
} as const;
