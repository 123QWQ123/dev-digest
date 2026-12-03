/* Pure helpers that align the server's Smart Diff groups with the PR detail's files. */
import type { PrFile, SmartDiffResponse, SmartDiffRole } from "@devdigest/shared";

export interface AlignedGroup {
  role: SmartDiffRole;
  files: PrFile[];
}

/**
 * Attach each group's files to the PR detail's `PrFile`s (they carry the patch) and
 * order them as GitHub does. Returns null when the two path sets differ (a stale
 * smart-diff vs a refreshed detail) — the caller falls back to Original order.
 */
export function alignGroups(
  files: readonly PrFile[],
  smartDiff: SmartDiffResponse,
): AlignedGroup[] | null {
  const index = new Map(files.map((f, i) => [f.path, i] as const));
  const grouped = smartDiff.groups.flatMap((g) => g.files.map((f) => f.path));
  if (grouped.length !== files.length || grouped.some((p) => !index.has(p))) return null;
  if (new Set(grouped).size !== grouped.length) return null;

  return smartDiff.groups.map((g) => ({
    role: g.role,
    files: g.files
      .map((f) => files[index.get(f.path)!]!)
      .sort((a, b) => index.get(a.path)! - index.get(b.path)!),
  }));
}

/** path → counted finding lines (dismissed ones are already excluded by the server). */
export function fileFindingLines(smartDiff: SmartDiffResponse): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const g of smartDiff.groups) for (const f of g.files) out.set(f.path, f.finding_lines);
  return out;
}

/** Number of files in a group with at least one counted finding (files, not findings). */
export function filesWithFindings(
  group: { files: readonly { path: string }[] },
  lines: ReadonlyMap<string, number[]>,
): number {
  return group.files.filter((f) => (lines.get(f.path)?.length ?? 0) > 0).length;
}
