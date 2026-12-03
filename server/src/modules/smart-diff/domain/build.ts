import type { SmartDiff, SmartDiffFile, SmartDiffRole } from '@devdigest/shared';
import { ROLE_ORDER } from '../constants.js';
import { classifyFile } from './classify.js';

export interface SmartDiffSourceFile {
  path: string;
  additions: number;
  deletions: number;
}

export interface SmartDiffSourceFinding {
  file: string;
  startLine: number;
  dismissed: boolean;
}

/** Group files by role (always all 5 groups) and attach the counted finding lines per file. */
export function buildSmartDiff(
  files: readonly SmartDiffSourceFile[],
  findings: readonly SmartDiffSourceFinding[],
): SmartDiff {
  const linesByPath = new Map<string, Set<number>>();
  for (const f of findings) {
    if (f.dismissed) continue;
    const set = linesByPath.get(f.file) ?? new Set<number>();
    set.add(f.startLine);
    linesByPath.set(f.file, set);
  }

  const byRole = new Map<SmartDiffRole, SmartDiffFile[]>(ROLE_ORDER.map((r) => [r, []]));
  let totalLines = 0;
  for (const file of files) {
    totalLines += file.additions + file.deletions;
    byRole.get(classifyFile(file.path))!.push({
      path: file.path,
      additions: file.additions,
      deletions: file.deletions,
      finding_lines: [...(linesByPath.get(file.path) ?? [])].sort((a, b) => a - b),
    });
  }

  return {
    groups: ROLE_ORDER.map((role) => ({ role, files: byRole.get(role) ?? [] })),
    split_suggestion: { too_big: false, total_lines: totalLines, proposed_splits: [] },
  };
}
