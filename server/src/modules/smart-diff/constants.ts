/**
 * Smart Diff rules — the SINGLE home of path patterns and display order (domain ring: pure data).
 * Strictly the course starter list (specs/m3-smart-diff.md, "Classification rules"): no extra patterns.
 * Paths are matched normalised (forward slashes, no leading `./` or `/`) and case-insensitively.
 */
import type { SmartDiffRole } from '@devdigest/shared';

/** Display order of the groups in the response. */
export const ROLE_ORDER: readonly SmartDiffRole[] = [
  'core',
  'tests',
  'wiring',
  'docs',
  'boilerplate',
];

export interface RoleRule {
  role: Exclude<SmartDiffRole, 'core'>;
  patterns: readonly RegExp[];
}

/** MATCH order: first rule with a matching pattern wins. `core` is the fallback. */
export const ROLE_RULES: readonly RoleRule[] = [
  {
    role: 'boilerplate',
    patterns: [
      /(^|\/)[^/]*\.lock$/,
      /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/,
      /^(dist|build)\//,
      /(^|\/)__snapshots__\//,
      /\.snap$/,
      /\.generated\.[^/]+$/,
      /\.min\.js$/,
    ],
  },
  {
    role: 'tests',
    patterns: [
      /\.test\.tsx?$/,
      /\.spec\.ts$/,
      /(^|\/)(test|tests|__tests__)\//,
      /^e2e\//,
    ],
  },
  {
    role: 'wiring',
    patterns: [
      /(^|\/)index\.(ts|js)$/,
      /(^|\/)[^/]*\.config\.[^/]+$/,
      /(^|\/)tsconfig[^/]*\.json$/,
      /(^|\/)\.eslintrc[^/]*$/,
      /(^|\/)\.env[^/]*$/,
      /(^|\/)docker-compose[^/]*\.yml$/,
      /^\.(github|claude)\//,
    ],
  },
  {
    role: 'docs',
    patterns: [/\.md$/, /^docs\//, /(^|\/)(readme|changelog)[^/]*$/, /(^|\/)license$/],
  },
];
