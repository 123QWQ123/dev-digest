/**
 * `classifyFile` — path → SmartDiffRole. Pins the STRICT course starter rule list
 * (specs/m3-smart-diff.md): boilerplate → tests → wiring → docs, first match wins,
 * otherwise core. Pure, no DB / HTTP.
 */
import { describe, it, expect } from 'vitest';
import type { SmartDiffRole } from '@devdigest/shared';
import { classifyFile } from '../src/modules/smart-diff/index.js';

const TABLE: ReadonlyArray<readonly [string, SmartDiffRole]> = [
  // --- boilerplate
  ['pnpm-lock.yaml', 'boilerplate'],
  ['client/pnpm-lock.yaml', 'boilerplate'],
  ['package-lock.json', 'boilerplate'],
  ['yarn.lock', 'boilerplate'],
  ['Cargo.lock', 'boilerplate'],
  ['src/types.generated.ts', 'boilerplate'],
  ['dist/app.min.js', 'boilerplate'],
  ['build/out.js', 'boilerplate'],
  // Contested: boilerplate is checked before tests; a snapshot is generated output.
  ['src/__tests__/__snapshots__/x.snap', 'boilerplate'],
  ['src/a.snap', 'boilerplate'],
  // --- tests
  ['src/foo.test.ts', 'tests'],
  ['src/Foo.test.tsx', 'tests'],
  ['src/foo.it.test.ts', 'tests'],
  ['src/foo.spec.ts', 'tests'],
  ['server/test/x.ts', 'tests'],
  ['src/tests/helper.ts', 'tests'],
  ['src/__tests__/x.ts', 'tests'],
  ['e2e/package.json', 'tests'],
  // Contested: tests are checked before docs (starter rule order, user decision).
  ['e2e/README.md', 'tests'],
  ['SRC/Foo.TEST.ts', 'tests'],
  // --- wiring
  ['src/index.ts', 'wiring'],
  ['lib/index.js', 'wiring'],
  ['vitest.config.ts', 'wiring'],
  ['tsconfig.json', 'wiring'],
  ['client/tsconfig.test.json', 'wiring'],
  ['.eslintrc.json', 'wiring'],
  ['.env.local', 'wiring'],
  ['docker-compose.yml', 'wiring'],
  ['.github/workflows/ci.yml', 'wiring'],
  // Contested: agent/tool config is checked before docs.
  ['.claude/skills/security/SKILL.md', 'wiring'],
  // --- docs
  ['docs/a.md', 'docs'],
  ['README.md', 'docs'],
  ['CHANGELOG', 'docs'],
  ['LICENSE', 'docs'],
  // A `specs/` folder is NOT tests.
  ['server/specs/m3-smart-diff.md', 'docs'],
  // --- core (strict starter list: everything else)
  ['src/foo.ts', 'core'],
  ['package.json', 'core'],
  ['src/index.tsx', 'core'],
  ['scripts/dev.sh', 'core'],
  ['Dockerfile', 'core'],
  ['client/src/App.tsx', 'core'],
  ['./src/foo.ts', 'core'],
  ['/src/foo.ts', 'core'],
  ['src\\win\\foo.ts', 'core'],
];

describe('classifyFile', () => {
  it.each(TABLE)('%s → %s', (path, role) => {
    expect(classifyFile(path)).toBe(role);
  });
});
