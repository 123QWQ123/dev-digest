/** Pure helpers for the DiffViewer. */
import type { PrFile } from "@devdigest/shared";
import { HUNK_HEADER_RE } from "./constants";

/** A file (and optionally a new-side line) the Files changed tab is opened at, e.g. from the PR Brief. */
export interface DiffTarget {
  file: string;
  line: number | null;
}

/** Identity of a target — effects re-apply when it changes (or when its card remounts). */
export function targetKey(target: DiffTarget | null | undefined): string | null {
  return target ? `${target.file}\u0000${target.line ?? ""}` : null;
}

/** Is `line` a new-side line shown in the parsed hunks (context or added; not a deletion or hunk header)? */
export function lineInHunks(lines: Line[], line: number | null): boolean {
  return line != null && lines.some((l) => l.kind !== "hunk" && l.kind !== "del" && l.newNo === line);
}

export interface Line {
  kind: "add" | "del" | "ctx" | "hunk";
  text: string;
  oldNo?: number;
  newNo?: number;
}

/** Parse unified-diff patch text into renderable lines with old/new line numbers. */
export function parsePatch(patch: string | null | undefined): Line[] {
  if (!patch) return [];
  const out: Line[] = [];
  let oldNo = 0;
  let newNo = 0;
  for (const raw of patch.split("\n")) {
    if (raw.startsWith("@@")) {
      const m = raw.match(HUNK_HEADER_RE);
      if (m) {
        oldNo = parseInt(m[1]!, 10);
        newNo = parseInt(m[2]!, 10);
      }
      out.push({ kind: "hunk", text: raw });
    } else if (raw.startsWith("+")) {
      out.push({ kind: "add", text: raw.slice(1), newNo });
      newNo++;
    } else if (raw.startsWith("-")) {
      out.push({ kind: "del", text: raw.slice(1), oldNo });
      oldNo++;
    } else {
      out.push({ kind: "ctx", text: raw.slice(raw.startsWith(" ") ? 1 : 0), oldNo, newNo });
      oldNo++;
      newNo++;
    }
  }
  return out;
}

/** Toolbar totals: file count and summed additions/deletions (null counts as 0). */
export function diffSummary(files: readonly PrFile[]): {
  files: number;
  additions: number;
  deletions: number;
} {
  return {
    files: files.length,
    additions: files.reduce((n, f) => n + (f.additions ?? 0), 0),
    deletions: files.reduce((n, f) => n + (f.deletions ?? 0), 0),
  };
}
