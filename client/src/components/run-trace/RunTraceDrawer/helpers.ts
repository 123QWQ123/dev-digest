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

/** Optional `### <type>` sub-heading, then the opening delimiter with the document's label. */
const DOC_OPEN = /^\n*(?:### [^\n]*\n)?<untrusted source="([^"]*)">\n/;
const UNTRUSTED_CLOSE = "\n</untrusted>";

/** The label reviewer-core writes for a path (`wrapUntrusted` replaces these characters). */
export function projectContextLabel(path: string): string {
  return path.replace(/["<>&\r\n]/g, "_");
}

/**
 * Split the stored `## Project context` block (`prompt_assembly.specs`) back into one
 * text per injected document, keyed by its label. Each document is
 * `<untrusted source="path">\n…\n</untrusted>`, optionally preceded by a `### <type>`
 * group heading; content escapes a literal `</untrusted>` and labels hold no quote or
 * newline, so splitting on the closing line is unambiguous. Documents are grouped by type
 * in the prompt, so their order may differ from the trace entries: match them by label.
 * Returns null when the block does not hold exactly `includedCount` well-formed documents
 * (the caller then shows the raw block).
 */
export function splitProjectContextBlock(specs: string, includedCount: number): Map<string, string> | null {
  const segments = specs.split(UNTRUSTED_CLOSE).slice(0, -1);
  const out = new Map<string, string>();
  for (const seg of segments) {
    const m = DOC_OPEN.exec(seg);
    if (!m) return null;
    out.set(m[1]!, seg.slice(m[0].length));
  }
  return segments.length === includedCount && out.size === includedCount ? out : null;
}
