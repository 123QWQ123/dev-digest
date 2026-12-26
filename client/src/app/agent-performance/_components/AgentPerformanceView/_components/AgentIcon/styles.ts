import type { CSSProperties } from "react";

export const s = {
  icon: (color: string): CSSProperties => ({ display: "inline-flex", verticalAlign: "middle", marginRight: 6, color }),
} as const;
