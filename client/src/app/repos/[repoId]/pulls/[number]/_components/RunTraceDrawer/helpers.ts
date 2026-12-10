import type { LogLine } from "@devdigest/ui";
import type { RunTrace } from "@devdigest/shared";

interface RawEvent {
  t: string;
  kind: string;
  msg: string;
}

/** Map run-bus events to the LiveLogStream LogLine shape. */
export function eventsToLog(events: RawEvent[]): LogLine[] {
  return events.map((e) => ({ t: e.t, k: e.kind as LogLine["k"], m: e.msg }));
}

/** Map a persisted trace's log to the LiveLogStream LogLine shape. */
export function traceLog(trace: RunTrace | undefined): LogLine[] {
  return trace?.log.map((l) => ({ t: l.t, k: l.kind as LogLine["k"], m: l.msg })) ?? [];
}

/** Seconds-formatted duration. */
export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Token in→out summary (e.g. "12k→1.5k"). */
export function formatTokens(tokensIn: number, tokensOut: number): string {
  return `${(tokensIn / 1000).toFixed(0)}k→${(tokensOut / 1000).toFixed(1)}k`;
}

const UNTRUSTED_OPEN = /^<untrusted source="[^"]*">\n/;
const UNTRUSTED_CLOSE = "\n</untrusted>";

/**
 * Split the stored `## Project context` block (`prompt_assembly.specs`) back into one
 * text per injected document. Each document is `<untrusted source="path">\n…\n</untrusted>`;
 * content escapes a literal `</untrusted>` and labels hold no quote or newline, so
 * splitting on the closing line is unambiguous. Returns null when the block does not
 * hold exactly `includedCount` documents (the caller then shows the raw block).
 */
export function splitProjectContextBlock(specs: string, includedCount: number): string[] | null {
  const segments = specs.split(UNTRUSTED_CLOSE).slice(0, -1);
  const texts = segments.map((seg, i) => (i === 0 ? seg : seg.replace(/^\n+/, "")).replace(UNTRUSTED_OPEN, ""));
  return texts.length === includedCount ? texts : null;
}
