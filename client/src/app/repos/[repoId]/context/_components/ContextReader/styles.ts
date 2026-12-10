import type { CSSProperties } from "react";

/** Co-located styles for the Project Context reader. */
export const s = {
  page: { maxWidth: 1200, margin: "0 auto", padding: "28px 32px" } satisfies CSSProperties,
  header: { marginBottom: 18 } satisfies CSSProperties,
  title: { fontSize: 22, fontWeight: 700 } satisfies CSSProperties,
  subtitle: { fontSize: 13, color: "var(--text-secondary)", marginTop: 4 } satisfies CSSProperties,
  /** Wraps at ~680 px, so the panel and the pane stack at 320 px without a media query. */
  layout: { display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" } satisfies CSSProperties,
  skeletons: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  notFound: {
    flex: "3 1 420px",
    fontSize: 13,
    color: "var(--text-secondary)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: 14,
  } satisfies CSSProperties,
} as const;
