import type { BriefFileRef, BriefFocusItem, BriefRisk } from '@devdigest/shared';
import type { BriefResult } from '@devdigest/reviewer-core';
import { MAX_FOCUS, MAX_RISKS, SEVERITY_ORDER } from '../constants.js';
import type { GroundedFile, GroundingIndex } from './facts.js';

/** Strip ONE leading `./`, `a/` or `b/` — unless the path as given is already in the universe. */
export function normalisePath(raw: string, index: GroundingIndex): string {
  if (index.has(raw)) return raw;
  const m = /^(?:\.\/|a\/|b\/)/.exec(raw);
  return m ? raw.slice(m[0].length) : raw;
}

/** Display string of a ref (`path`, `path:N`, `path:N-M`). Display only — never parsed back. */
export function formatRef(ref: BriefFileRef): string {
  if (ref.start_line === null) return ref.file;
  if (ref.end_line === null || ref.end_line === ref.start_line) return `${ref.file}:${ref.start_line}`;
  return `${ref.file}:${ref.start_line}-${ref.end_line}`;
}

const overlaps = (ranges: readonly [number, number][], s: number, e: number): boolean =>
  ranges.some(([a, b]) => s <= b && e >= a);

/** AC-41: keep the range on overlap with a changed range or when it contains a caller line. */
function groundRef(file: string, start: number | null, end: number | null, g: GroundedFile): BriefFileRef {
  const pathOnly: BriefFileRef = { file, start_line: null, end_line: null };
  if (start === null) return pathOnly;
  const e = end === null ? start : end;
  const [lo, hi] = e < start ? [e, start] : [start, e];
  const keep = (g.changed && overlaps(g.ranges, lo, hi)) || g.callerLines.some((l) => l >= lo && l <= hi);
  return keep ? { file, start_line: lo, end_line: end === null ? null : hi } : pathOnly;
}

/** AC-40: line of a focus item on a changed file or a blast-only file. */
function groundLine(line: number | null, g: GroundedFile): number | null {
  if (g.changed) {
    const known = line !== null && (g.ranges.some(([a, b]) => line >= a && line <= b) || g.callerLines.includes(line));
    if (known) return line;
    return g.ranges[0]?.[0] ?? null;
  }
  if (line !== null && g.callerLines.includes(line)) return line;
  return g.callerLines[0] ?? null;
}

/**
 * Accept the model output only after grounding (AC-10, AC-40, AC-41): paths outside the universe are
 * dropped (risks left without a ref too), lines are corrected, risks sorted high → low then in model
 * order and capped, focus kept in model order and capped. Refs stay structured; `file_refs` are display.
 */
export function groundBrief(
  result: BriefResult,
  index: GroundingIndex,
): { risks: BriefRisk[]; review_focus: BriefFocusItem[] } {
  const risks: BriefRisk[] = [];
  for (const r of result.risks) {
    const refs: BriefFileRef[] = [];
    for (const ref of r.refs) {
      const file = normalisePath(ref.file, index);
      const g = index.get(file);
      if (g) refs.push(groundRef(file, ref.start_line, ref.end_line, g));
    }
    if (refs.length === 0) continue;
    risks.push({
      kind: r.kind,
      title: r.title,
      explanation: r.explanation,
      severity: r.severity,
      refs,
      file_refs: refs.map(formatRef),
    });
  }
  const sorted = risks
    .map((r, i) => ({ r, i }))
    .sort((a, b) => SEVERITY_ORDER[a.r.severity] - SEVERITY_ORDER[b.r.severity] || a.i - b.i)
    .map((x) => x.r)
    .slice(0, MAX_RISKS);

  const review_focus: BriefFocusItem[] = [];
  for (const f of result.review_focus) {
    const file = normalisePath(f.file, index);
    const g = index.get(file);
    if (!g) continue;
    review_focus.push({ file, line: groundLine(f.line, g), reason: f.reason });
  }
  return { risks: sorted, review_focus: review_focus.slice(0, MAX_FOCUS) };
}
