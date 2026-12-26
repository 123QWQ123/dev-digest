import type { CSSProperties } from "react";

export const is = {
  droppedBlock: { marginTop: 12 } satisfies CSSProperties,
  droppedList: { margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6 } satisfies CSSProperties,
  droppedLocation: { color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
