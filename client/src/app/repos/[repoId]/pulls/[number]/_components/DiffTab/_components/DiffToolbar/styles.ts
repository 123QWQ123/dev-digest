/* DiffToolbar styles. */
import type { CSSProperties } from "react";

export const ts = {
  right: { display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" },
  muted: { fontSize: 12, color: "var(--text-muted)" },
  orderGroup: { display: "inline-flex", gap: 4 },
} satisfies Record<string, CSSProperties>;
