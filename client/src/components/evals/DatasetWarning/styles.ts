import type { CSSProperties } from "react";

export const s = {
  note: {
    fontSize: 13,
    padding: "8px 12px",
    borderRadius: 6,
    border: "1px solid var(--warn, #f5a524)",
    color: "var(--text-primary)",
  } satisfies CSSProperties,
};
