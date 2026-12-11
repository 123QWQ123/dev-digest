import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 } satisfies CSSProperties,
  /** File name, the tabs and the trailing slot in one row, like the L05 design. */
  bar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    padding: "12px 24px",
    borderBottom: "1px solid var(--border)",
  } satisfies CSSProperties,
  list: { display: "flex", gap: 4 } satisfies CSSProperties,
  trailing: { marginLeft: "auto" } satisfies CSSProperties,
  /** Pill tabs: the active one is boxed and bold (not colour only). */
  tab: (active: boolean, disabled: boolean): CSSProperties => ({
    minHeight: 28,
    padding: "4px 12px",
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: active ? "var(--border-strong)" : "transparent",
    background: active ? "var(--bg-hover)" : "none",
    fontSize: 13,
    fontWeight: active ? 600 : 500,
    color: disabled ? "var(--text-muted)" : active ? "var(--text-primary)" : "var(--text-secondary)",
    cursor: disabled ? "not-allowed" : "pointer",
  }),
  panel: { padding: "16px 24px", flex: 1, minHeight: 0, overflowY: "auto" } satisfies CSSProperties,
} as const;
