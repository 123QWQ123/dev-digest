import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  notes: { display: "flex", flexDirection: "column", gap: 6, padding: "0 4px" } satisfies CSSProperties,
  note: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12.5,
    color: "var(--warn)",
  } satisfies CSSProperties,
  infoWrap: { position: "relative", display: "inline-flex" } satisfies CSSProperties,
  infoBtn: {
    display: "inline-flex",
    padding: 2,
    border: "none",
    background: "none",
    color: "var(--text-muted)",
    cursor: "help",
  } satisfies CSSProperties,
  tooltip: {
    position: "absolute",
    top: "100%",
    left: 0,
    marginTop: 4,
    zIndex: 10,
    whiteSpace: "nowrap",
    padding: "6px 10px",
    fontSize: 12,
    borderRadius: 6,
    border: "1px solid var(--border-strong)",
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  usage: { fontVariantNumeric: "tabular-nums" } satisfies CSSProperties,
} as const;
