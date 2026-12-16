import type { CSSProperties } from "react";

/** Page-level styles shared by the Multi-Agent Review screens (landing and results). */
export const s = {
  page: { padding: "24px 32px 44px", maxWidth: 1400, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 } satisfies CSSProperties,
  h1: { fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 } satisfies CSSProperties,
  subtitle: { fontSize: 14, color: "var(--text-secondary)", margin: 0 } satisfies CSSProperties,
} as const;
