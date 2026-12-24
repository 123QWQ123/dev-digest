import type { CSSProperties } from "react";
import { s as pageStyles } from "../../styles";

const cell: CSSProperties = { padding: "8px 10px", whiteSpace: "nowrap", borderBottom: "1px solid var(--border)" };

export const s = {
  scroll: { overflowX: "auto" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 } satisfies CSSProperties,
  caption: {
    textAlign: "left",
    fontSize: 11,
    fontWeight: 600,
    color: "var(--text-muted)",
    textTransform: "uppercase",
    marginBottom: 8,
  } satisfies CSSProperties,
  th: { ...cell, textAlign: "left", color: "var(--text-muted)", fontWeight: 500 } satisfies CSSProperties,
  td: cell,
  name: { ...cell, textAlign: "left", fontWeight: 600 } satisfies CSSProperties,
  view: pageStyles.link,
  truncate: {
    display: "inline-block",
    maxWidth: 240,
    overflow: "hidden",
    textOverflow: "ellipsis",
    verticalAlign: "bottom",
  } satisfies CSSProperties,
} as const;
