import type { BlastCallerRow } from '../types.js';

/**
 * Keep at most `max` callers per (declaring file, symbol) group — not globally.
 * Input must already be sorted best-ranked first; order is preserved.
 * `capped` lists the `viaFile::viaSymbol` keys of the groups that lost callers.
 */
export function capCallersPerGroup(
  callers: readonly BlastCallerRow[],
  max: number,
): { kept: BlastCallerRow[]; capped: string[] } {
  const perGroup = new Map<string, number>();
  const capped = new Set<string>();
  const kept: BlastCallerRow[] = [];
  for (const c of callers) {
    const groupKey = `${c.viaFile}::${c.viaSymbol}`;
    const n = perGroup.get(groupKey) ?? 0;
    if (n >= max) {
      capped.add(groupKey);
      continue;
    }
    perGroup.set(groupKey, n + 1);
    kept.push(c);
  }
  return { kept, capped: [...capped] };
}
