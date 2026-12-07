import type { CSSProperties } from "react";

export const s = {
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 } satisfies CSSProperties,
  group: { border: "1px solid var(--border)", borderRadius: 6 } satisfies CSSProperties,
  head: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    width: "100%",
    padding: "8px 10px",
    background: "transparent",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    color: "var(--text-primary)",
    fontSize: 13,
  } satisfies CSSProperties,
  chevron: (open: boolean): CSSProperties => ({
    flexShrink: 0,
    transform: open ? "rotate(0deg)" : "rotate(-90deg)",
    transition: "transform 120ms",
  }),
  symbol: { fontWeight: 600, fontFamily: "var(--font-mono)" } satisfies CSSProperties,
  file: { fontSize: 11.5, color: "var(--text-muted)", fontFamily: "var(--font-mono)" } satisfies CSSProperties,
  count: { marginLeft: "auto", fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" } satisfies CSSProperties,
  body: { padding: "0 10px 10px 30px", display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  callers: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 3 } satisfies CSSProperties,
  caller: { display: "flex", gap: 10, justifyContent: "space-between", fontSize: 12.5 } satisfies CSSProperties,
  plain: { fontFamily: "var(--font-mono)", color: "var(--text-secondary)" } satisfies CSSProperties,
  callerName: { color: "var(--text-secondary)", fontFamily: "var(--font-mono)" } satisfies CSSProperties,
  chips: { display: "flex", flexWrap: "wrap", gap: 6 } satisfies CSSProperties,
  caption: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
