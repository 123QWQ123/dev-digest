import type { CSSProperties } from "react";

export const s = {
  // Fixed-width columns: more than ~5 scroll horizontally instead of squeezing.
  row: { display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8, alignItems: "stretch" } satisfies CSSProperties,
} as const;
