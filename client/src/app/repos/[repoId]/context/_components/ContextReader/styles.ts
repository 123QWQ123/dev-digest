import type { CSSProperties } from "react";

/** Co-located styles for the Project Context reader: a full-height panel + pane, like the L05 design. */
export const s = {
  page: { height: "100%", minHeight: 0, display: "flex", flexDirection: "column" } satisfies CSSProperties,
  /** Loading / error / empty states: a padded column with the page heading. */
  statePage: { padding: "24px 28px", display: "flex", flexDirection: "column", gap: 14 } satisfies CSSProperties,
  title: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    color: "var(--text-secondary)",
    margin: 0,
  } satisfies CSSProperties,
  /** Wraps below ~740 px, so the panel and the pane stack at 320 px without a media query. */
  layout: { flex: 1, minHeight: 0, display: "flex", flexWrap: "wrap", alignItems: "stretch" } satisfies CSSProperties,
  skeletons: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  notFound: {
    flex: "3 1 420px",
    fontSize: 13,
    color: "var(--text-secondary)",
    padding: "20px 24px",
  } satisfies CSSProperties,
} as const;
