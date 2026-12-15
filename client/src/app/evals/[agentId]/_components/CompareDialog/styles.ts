import type { CSSProperties } from "react";

export const s = {
  body: { padding: "16px 24px", display: "flex", flexDirection: "column", gap: 14, outline: "none" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 } satisfies CSSProperties,
  th: { textAlign: "left", padding: "6px 10px", color: "var(--text-muted)", fontWeight: 500, borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  td: { padding: "6px 10px", borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  rowHeader: { padding: "6px 10px", borderBottom: "1px solid var(--border)", textAlign: "left", fontWeight: 500 } satisfies CSSProperties,
  heading: { fontSize: 13, fontWeight: 600, margin: 0 } satisfies CSSProperties,
  diff: {
    maxHeight: 240,
    overflow: "auto",
    margin: 0,
    padding: 8,
    fontSize: 12,
    border: "1px solid var(--border)",
    borderRadius: 6,
  } satisfies CSSProperties,
  line: (type: "same" | "add" | "del"): CSSProperties => ({
    whiteSpace: "pre-wrap",
    background: type === "add" ? "rgba(48,164,108,0.15)" : type === "del" ? "rgba(229,72,77,0.15)" : "transparent",
  }),
  footer: { display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end", flexWrap: "wrap" } satisfies CSSProperties,
  hint: { fontSize: 12.5, color: "var(--text-secondary)", marginRight: "auto" } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--danger, #e5484d)" } satisfies CSSProperties,
} as const;
