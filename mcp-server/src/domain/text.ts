// Pure text hygiene for untrusted review output (finding titles, rationale, summaries, rules).

// ANSI CSI and OSC sequences.
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
// C0 controls except \t \n, DEL and C1 controls.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

/** Remove ANSI escape sequences and control characters (keeps \n and \t). */
export function stripControl(input: string): string {
  return input.replace(ANSI, '').replace(CONTROL, '');
}

/** Truncate to `max` characters, marking the cut with an ellipsis. */
export function clip(input: string, max: number): string {
  if (input.length <= max) return input;
  return `${input.slice(0, Math.max(0, max - 1))}…`;
}

/** stripControl + clip: the standard treatment for any text coming from the API. */
export function sanitize(input: string, max: number): string {
  return clip(stripControl(input), max);
}
