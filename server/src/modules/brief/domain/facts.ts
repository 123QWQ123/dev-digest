import type {
  BlastRadiusReport,
  BriefMissingInput,
  Intent,
} from '@devdigest/shared';
import type { BriefFileFact, BriefPromptInput } from '@devdigest/reviewer-core';
import { classifyFile } from '../../smart-diff/index.js';

/** A persisted changed file of the PR (patch is NULL for binary / truncated files). */
export interface FileRow {
  path: string;
  additions: number;
  deletions: number;
  patch: string | null;
}

const HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * New-side line numbers of the lines ADDED by a patch (`+` lines only), merged into inclusive
 * ranges. Context lines are not changed lines; a deletion-only hunk contributes nothing.
 */
export function addedLineRanges(patch: string | null): [number, number][] {
  if (!patch) return [];
  const ranges: [number, number][] = [];
  let cursor = 0;
  let inHunk = false;
  for (const line of patch.split('\n')) {
    const header = HUNK_HEADER.exec(line);
    if (header) {
      cursor = Number(header[1]);
      inHunk = true;
      continue;
    }
    if (!inHunk) continue;
    if (line.startsWith('+')) {
      const last = ranges[ranges.length - 1];
      if (last && last[1] === cursor - 1) last[1] = cursor;
      else ranges.push([cursor, cursor]);
      cursor += 1;
    } else if (line.startsWith('-') || line.startsWith('\\')) {
      // old side only / "\ No newline at end of file"
    } else {
      cursor += 1; // context line
    }
  }
  return ranges;
}

/** Per-file facts for EVERY changed file, patchless ones included (`has_patch:false`, no ranges). */
export function fileFacts(rows: readonly FileRow[]): BriefFileFact[] {
  return rows.map((r) => ({
    path: r.path,
    role: classifyFile(r.path),
    additions: r.additions,
    deletions: r.deletions,
    ranges: addedLineRanges(r.patch),
    has_patch: r.patch !== null && r.patch !== '',
  }));
}

/** AC-46: complete when every changed file of the PR was read. */
export function fileSnapshot(
  rowsRead: number,
  filesTotal: number,
): { complete: boolean; files_read: number; files_total: number } {
  return { complete: rowsRead >= filesTotal, files_read: rowsRead, files_total: Math.max(filesTotal, rowsRead) };
}

const hasBlastData = (b: BlastRadiusReport): boolean =>
  b.changed_symbols.length > 0 || b.downstream.some((d) => d.callers.length > 0);

/**
 * AC-11: which inputs are missing. Blast is missing when the lookup failed, or the report is degraded
 * with no symbols and no callers (a partial index that still has data is NOT missing).
 */
export function missingInputs(intent: Intent | null, blast: BlastRadiusReport | 'error'): BriefMissingInput[] {
  const missing: BriefMissingInput[] = [];
  if (!intent) missing.push('intent');
  if (blast === 'error' || (blast.degraded && !hasBlastData(blast))) missing.push('blast');
  return missing;
}

/** Blast block of the prompt input: summary, changed symbols, callers with lines. */
export function blastForPrompt(report: BlastRadiusReport): NonNullable<BriefPromptInput['blast']> {
  return {
    summary: report.summary,
    changed_symbols: report.changed_symbols,
    callers: report.downstream.flatMap((d) =>
      d.callers.map((c) => ({ symbol: d.symbol, name: c.name, file: c.file, line: c.line })),
    ),
  };
}

/** What the grounding gate knows about one path of the universe. */
export interface GroundedFile {
  /** True for a changed file of the PR (patchless included). */
  changed: boolean;
  /** Added-line ranges (changed files only; ascending). */
  ranges: [number, number][];
  /** Known blast caller lines of this file, in report order. */
  callerLines: number[];
}

/** Grounding universe: changed files ∪ blast declaring files ∪ blast caller files. */
export type GroundingIndex = Map<string, GroundedFile>;

export function groundingIndex(files: readonly BriefFileFact[], blast: BlastRadiusReport | null): GroundingIndex {
  const index: GroundingIndex = new Map();
  const entry = (path: string): GroundedFile => {
    let e = index.get(path);
    if (!e) index.set(path, (e = { changed: false, ranges: [], callerLines: [] }));
    return e;
  };
  for (const f of files) {
    const e = entry(f.path);
    e.changed = true;
    e.ranges = f.ranges;
  }
  if (blast) {
    for (const s of blast.changed_symbols) entry(s.file);
    for (const d of blast.downstream) {
      entry(d.file);
      for (const c of d.callers) entry(c.file).callerLines.push(c.line);
    }
  }
  return index;
}
