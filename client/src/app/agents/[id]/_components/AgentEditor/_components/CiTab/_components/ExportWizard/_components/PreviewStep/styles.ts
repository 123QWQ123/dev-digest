import type { CSSProperties } from "react";

export const s = {
  layout: { display: "grid", gridTemplateColumns: "240px 1fr", gap: 16 } satisfies CSSProperties,
  label: { fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 8 } satisfies CSSProperties,
  file: (active: boolean): CSSProperties => ({
    display: "block",
    width: "100%",
    textAlign: "left",
    padding: "6px 8px",
    marginBottom: 4,
    borderRadius: 6,
    fontSize: 12,
    border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
    wordBreak: "break-all",
  }),
  pre: {
    margin: 0,
    padding: 12,
    fontSize: 12,
    borderRadius: 7,
    border: "1px solid var(--border)",
    overflow: "auto",
    maxHeight: 320,
    whiteSpace: "pre-wrap",
  } satisfies CSSProperties,
  blocked: { fontSize: 13, color: "var(--crit)", marginTop: 12 } satisfies CSSProperties,
} as const;
