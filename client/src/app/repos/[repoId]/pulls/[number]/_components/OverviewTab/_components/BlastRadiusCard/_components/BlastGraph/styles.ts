import type { CSSProperties } from "react";
import type { GraphNodeKind } from "./layout";

export const NODE_COLOR: Record<GraphNodeKind, { fill: string; stroke: string }> = {
  symbol: { fill: "var(--accent-bg)", stroke: "var(--accent)" },
  caller: { fill: "var(--bg-surface)", stroke: "var(--border-strong)" },
  endpoint: { fill: "var(--info-bg)", stroke: "var(--info)" },
  cron: { fill: "var(--warn-bg)", stroke: "var(--warn)" },
};

export const s = {
  svg: { width: "100%", height: "auto", maxHeight: 520 } satisfies CSSProperties,
  scroll: { overflow: "auto" } satisfies CSSProperties,
  text: { fontSize: 11.5, fill: "var(--text-primary)", fontFamily: "var(--font-mono)" } satisfies CSSProperties,
  legend: { display: "flex", flexWrap: "wrap", gap: 14, fontSize: 12, color: "var(--text-secondary)" } satisfies CSSProperties,
  legendItem: { display: "inline-flex", alignItems: "center", gap: 6 } satisfies CSSProperties,
  swatch: (kind: GraphNodeKind): CSSProperties => ({
    width: 10,
    height: 10,
    borderRadius: 2,
    background: NODE_COLOR[kind].fill,
    border: `1px solid ${NODE_COLOR[kind].stroke}`,
  }),
  empty: { fontSize: 13, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
