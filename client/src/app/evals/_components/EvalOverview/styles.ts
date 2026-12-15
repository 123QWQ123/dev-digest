import type { CSSProperties } from "react";

export const s = {
  page: { padding: 28, maxWidth: 1100, display: "flex", flexDirection: "column", gap: 20 } satisfies CSSProperties,
  header: { display: "flex", alignItems: "flex-start", gap: 12 } satisfies CSSProperties,
  h1: { fontSize: 20, fontWeight: 700, margin: 0 } satisfies CSSProperties,
  subtitle: { fontSize: 13, color: "var(--text-secondary)", margin: "4px 0 0" } satisfies CSSProperties,
  right: { marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 } satisfies CSSProperties,
  heading: { fontSize: 14, fontWeight: 600, margin: "0 0 8px" } satisfies CSSProperties,
  scroll: { overflowX: "auto" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 } satisfies CSSProperties,
  th: { textAlign: "left", padding: "6px 10px", color: "var(--text-muted)", fontWeight: 500, whiteSpace: "nowrap", borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  td: { padding: "8px 10px", whiteSpace: "nowrap", borderBottom: "1px solid var(--border)" } satisfies CSSProperties,
  status: { fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--danger, #e5484d)" } satisfies CSSProperties,
  result: { fontSize: 13, display: "flex", flexDirection: "column", gap: 4 } satisfies CSSProperties,
} as const;
