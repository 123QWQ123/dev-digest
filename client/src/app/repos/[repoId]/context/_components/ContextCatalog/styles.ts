import type { CSSProperties } from "react";

/** Co-located styles for the Project Context catalog. */
export const s = {
  page: { maxWidth: 900, margin: "0 auto", padding: "28px 32px" } satisfies CSSProperties,
  header: { display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 18 } satisfies CSSProperties,
  title: { fontSize: 22, fontWeight: 700 } satisfies CSSProperties,
  subtitle: { fontSize: 13, color: "var(--text-secondary)", marginTop: 4 } satisfies CSSProperties,
  filter: {
    marginLeft: "auto",
    width: 240,
    background: "var(--bg-elevated)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    padding: "6px 10px",
    fontSize: 13,
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  footer: { fontSize: 12, color: "var(--text-muted)", marginTop: 14 } satisfies CSSProperties,
  list: { display: "flex", flexDirection: "column", gap: 6 } satisfies CSSProperties,
  row: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "8px 12px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--bg-elevated)",
  } satisfies CSSProperties,
  path: { flex: 1, minWidth: 0, fontSize: 13, color: "var(--text-primary)", wordBreak: "break-all" } satisfies CSSProperties,
  tokens: { fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" } satisfies CSSProperties,
  attached: { display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" } satisfies CSSProperties,
  none: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  textBtn: {
    background: "none",
    border: "none",
    padding: 0,
    fontSize: 12,
    color: "var(--accent)",
    cursor: "pointer",
  } satisfies CSSProperties,
  hint: { fontSize: 13, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
