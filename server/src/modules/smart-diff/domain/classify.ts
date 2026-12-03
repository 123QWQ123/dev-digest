import type { SmartDiffRole } from '@devdigest/shared';
import { ROLE_RULES } from '../constants.js';

/** `\` → `/`, strip leading `./` and `/`, lower-case. */
function normalisePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^(\.?\/)+/, '').toLowerCase();
}

/** Role of a changed file. Pure: first matching rule wins, otherwise `core`. */
export function classifyFile(path: string): SmartDiffRole {
  const p = normalisePath(path);
  for (const rule of ROLE_RULES) {
    if (rule.patterns.some((re) => re.test(p))) return rule.role;
  }
  return 'core';
}
