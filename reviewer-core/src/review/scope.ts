import type { Finding } from '@devdigest/shared';

/**
 * Safe scope filter (SECURITY-CRITICAL: it can hide findings).
 *
 * Only an `out` finding that is a WARNING/SUGGESTION AND not a security/bug
 * category is dropped. CRITICAL and security/bug findings are never dropped,
 * whatever the intent says. If the filter would remove EVERY `out` finding, the
 * single most serious one is kept as a signal. Pure and order-preserving.
 */

export const SCOPE_DROP_REASON = 'out_of_scope';

const PROTECTED_CATEGORIES = new Set<string>(['security', 'bug']);
const SEVERITY_RANK: Record<string, number> = { CRITICAL: 0, WARNING: 1, SUGGESTION: 2 };
const rank = (f: Finding): number => SEVERITY_RANK[f.severity] ?? 3;

export interface ScopeFilterResult {
  kept: Finding[];
  dropped: { finding: Finding; reason: string }[];
}

function isDroppable(f: Finding): boolean {
  return (
    f.scope === 'out' &&
    f.severity !== 'CRITICAL' &&
    !PROTECTED_CATEGORIES.has(f.category)
  );
}

export function applyScopeFilter(findings: Finding[]): ScopeFilterResult {
  const outCount = findings.filter((f) => f.scope === 'out').length;
  const dropIdx = new Set<number>();
  findings.forEach((f, i) => {
    if (isDroppable(f)) dropIdx.add(i);
  });

  // Every `out` finding would vanish → keep the most serious one (then highest
  // confidence, then original order) so the user still sees that something was out of scope.
  const outKept = outCount - dropIdx.size;
  if (outCount > 0 && outKept === 0) {
    let best = -1;
    for (const i of dropIdx) {
      const cur = findings[i]!;
      const b = best === -1 ? undefined : findings[best];
      if (!b || rank(cur) < rank(b) || (rank(cur) === rank(b) && cur.confidence > b.confidence)) {
        best = i;
      }
    }
    if (best !== -1) dropIdx.delete(best);
  }

  const kept: Finding[] = [];
  const dropped: ScopeFilterResult['dropped'] = [];
  findings.forEach((f, i) => {
    if (dropIdx.has(i)) dropped.push({ finding: f, reason: SCOPE_DROP_REASON });
    else kept.push(f);
  });
  return { kept, dropped };
}
