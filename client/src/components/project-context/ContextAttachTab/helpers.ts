import type { ContextAttachment, ContextAttachmentSet, ProjectContextEntry, SpecFile } from "@/lib/types";

/** One row of a Context tab: a repo document + its attach state for the owner. */
export interface AttachRowModel {
  path: string;
  attached: boolean;
  /** Attached but no longer in the clone. */
  missing: boolean;
  tokens: number;
  type: SpecFile["type"] | null;
}

/** Attached documents first (saved order, incl. missing ones), then the rest by path. */
export function buildRows(files: SpecFile[], items: ContextAttachment[]): AttachRowModel[] {
  const attachedPaths = new Set(items.map((i) => i.path));
  const attached: AttachRowModel[] = items.map((i) => ({
    path: i.path,
    attached: true,
    missing: i.missing,
    tokens: i.tokens,
    type: i.type,
  }));
  const rest: AttachRowModel[] = files
    .filter((f) => !attachedPaths.has(f.path))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => ({ path: f.path, attached: false, missing: false, tokens: f.tokens, type: f.type }));
  return [...attached, ...rest];
}

/** The ordered attached paths (missing ones included: a PUT replaces the whole set). */
export function attachedPaths(rows: AttachRowModel[]): string[] {
  return rows.filter((r) => r.attached).map((r) => r.path);
}

/** Tick/untick: ticking appends at the end of the attached block; unticking removes it. */
export function toggle(paths: string[], path: string): string[] {
  return paths.includes(path) ? paths.filter((p) => p !== path) : [...paths, path];
}

/** Move an attached path to another index (clamped). */
export function move(paths: string[], path: string, toIndex: number): string[] {
  const from = paths.indexOf(path);
  if (from < 0) return paths;
  const to = Math.max(0, Math.min(paths.length - 1, toIndex));
  if (to === from) return paths;
  const next = [...paths];
  next.splice(from, 1);
  next.splice(to, 0, path);
  return next;
}

/** Tokens of the attached documents that still exist. */
export function sumTokens(rows: Pick<AttachRowModel, "attached" | "missing" | "tokens">[]): number {
  return rows.reduce((sum, r) => (r.attached && !r.missing ? sum + r.tokens : sum), 0);
}

export function matchesFilter(path: string, q: string): boolean {
  const needle = q.trim().toLowerCase();
  return !needle || path.toLowerCase().includes(needle);
}

/**
 * Tokens a run would inject for this owner (agent: own + effective skills' docs, deduped).
 * No cap is applied (SPEC-01 rev 6), so every included entry counts.
 */
export function effectiveTokens(effective: ProjectContextEntry[]): number {
  return effective.reduce((n, e) => (e.status === "included" ? n + e.tokens : n), 0);
}

/** Split a path into dimmed folder + file name for display. */
export function splitPath(path: string): { dir: string; name: string } {
  const i = path.lastIndexOf("/");
  return i < 0 ? { dir: "", name: path } : { dir: path.slice(0, i + 1), name: path.slice(i + 1) };
}

/** The set a save would produce, for the optimistic cache update. */
export function optimisticSet(
  current: ContextAttachmentSet,
  paths: string[],
  rows: AttachRowModel[],
): ContextAttachmentSet {
  const byPath = new Map(rows.map((r) => [r.path, r]));
  const items: ContextAttachment[] = paths.map((p) => {
    const r = byPath.get(p);
    return { path: p, tokens: r?.tokens ?? 0, missing: r?.missing ?? false, type: r?.type ?? null };
  });
  return { ...current, items, total_tokens: sumTokens(items.map((i) => ({ ...i, attached: true }))) };
}

/**
 * The "Serializes as" preview: the attached, present documents grouped under a `### <type>`
 * sub-heading per type, groups in order of first appearance, attach order kept inside a group
 * (the same grouping reviewer-core uses for `## Project context`).
 */
export function serializedPreview(rows: AttachRowModel[], heading: string): string {
  const groups = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.attached || r.missing) continue;
    const type = r.type ?? "docs";
    groups.set(type, [...(groups.get(type) ?? []), r.path]);
  }
  return [heading, ...[...groups].flatMap(([type, paths]) => [`### ${type}`, ...paths])].join("\n");
}
