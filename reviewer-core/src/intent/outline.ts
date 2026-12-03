import type { UnifiedDiff } from '@devdigest/shared';

export interface OutlineCaps {
  maxFiles: number;
  maxHunksPerFile: number;
}

export const DEFAULT_OUTLINE_CAPS: OutlineCaps = { maxFiles: 40, maxHunksPerFile: 6 };

/**
 * A compact picture of the change: `path (+a/-d)` per file followed by the
 * `@@ -a,b +c,d @@` header of each hunk. NEVER hunk bodies — the classifier
 * needs the shape of the change, not its code.
 */
export function diffOutline(
  diff: UnifiedDiff,
  caps: OutlineCaps = DEFAULT_OUTLINE_CAPS,
): string {
  const lines: string[] = [];
  for (const f of diff.files.slice(0, caps.maxFiles)) {
    lines.push(`${f.path} (+${f.additions}/-${f.deletions})`);
    for (const h of f.hunks.slice(0, caps.maxHunksPerFile)) {
      lines.push(`  @@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`);
    }
    if (f.hunks.length > caps.maxHunksPerFile) {
      lines.push(`  … ${f.hunks.length - caps.maxHunksPerFile} more hunk(s)`);
    }
  }
  if (diff.files.length > caps.maxFiles) {
    lines.push(`… ${diff.files.length - caps.maxFiles} more file(s)`);
  }
  return lines.join('\n');
}
