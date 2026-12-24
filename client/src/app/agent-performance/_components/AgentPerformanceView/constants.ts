/** Ring colours by position; the legend names every part, so colour is never the only cue. */
export const SEGMENT_COLORS = [
  "var(--accent)",
  "var(--warn)",
  "var(--ok)",
  "var(--info)",
  "var(--crit)",
  "#a78bfa",
  "var(--text-muted)",
] as const;

/** Icon of an agent without a part in the ring. Not `--text-muted`: that is a ring colour. */
export const NEUTRAL_AGENT_COLOR = "var(--text-secondary)";
