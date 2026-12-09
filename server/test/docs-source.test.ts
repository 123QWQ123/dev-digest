import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FsProjectDocsSource } from '../src/adapters/docs/index.js';
import { loadConfig } from '../src/platform/config.js';

describe('FsProjectDocsSource', () => {
  let base: string;
  let clone: string;
  const src = new FsProjectDocsSource();

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'docs-source-'));
    clone = join(base, 'clone');
    for (const d of ['server/specs', 'node_modules/x/docs', 'vendor/docs', '.git/docs', 'docs']) {
      await mkdir(join(clone, d), { recursive: true });
    }
    await writeFile(join(clone, 'server/specs/a.md'), '# a');
    await writeFile(join(clone, 'node_modules/x/docs/b.md'), '# b');
    await writeFile(join(clone, 'vendor/docs/c.md'), '# c');
    await writeFile(join(clone, '.git/docs/d.md'), '# d');
    await writeFile(join(base, 'outside.md'), 'SECRET');
    await symlink('../../outside.md', join(clone, 'docs/evil.md'));
    await writeFile(join(clone, 'docs/bin.md'), Buffer.from([0x23, 0x00, 0xff, 0xfe, 0x41]));
    await writeFile(join(clone, 'docs/big.md'), 'x'.repeat(3 * 1024 * 1024));
    await writeFile(join(clone, 'docs/notes.txt'), 'not markdown');
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('AC-1: excludes .git, node_modules, vendor and symlinks; lists only regular .md files', async () => {
    const paths = (await src.listMarkdown(clone)).map((f) => f.path).sort();
    expect(paths).toEqual(['docs/big.md', 'docs/bin.md', 'server/specs/a.md']);
  });

  it('AC-1: listing carries size and mtime', async () => {
    const a = (await src.listMarkdown(clone)).find((f) => f.path === 'server/specs/a.md');
    expect(a?.size).toBe(3);
    expect(a?.mtimeMs).toBeGreaterThan(0);
  });

  it('reads a normal document in full', async () => {
    expect(await src.read(clone, 'server/specs/a.md')).toBe('# a');
  });

  it('returns null for a binary file, a file over 2 MB, a symlink out of the clone and traversal', async () => {
    expect(await src.read(clone, 'docs/bin.md')).toBeNull();
    expect(await src.read(clone, 'docs/big.md')).toBeNull();
    expect(await src.read(clone, 'docs/evil.md')).toBeNull();
    expect(await src.read(clone, '../outside.md')).toBeNull();
    expect(await src.read(clone, 'docs/missing.md')).toBeNull();
  });
});

describe('PROJECT_CONTEXT_ROOTS config', () => {
  it('defaults to specs, docs, insights when unset or blank', () => {
    expect(loadConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv).projectContextRoots).toEqual([
      'specs',
      'docs',
      'insights',
    ]);
    expect(
      loadConfig({ NODE_ENV: 'test', PROJECT_CONTEXT_ROOTS: ' , ' } as NodeJS.ProcessEnv)
        .projectContextRoots,
    ).toEqual(['specs', 'docs', 'insights']);
  });

  it('trims names and drops empties', () => {
    const c = loadConfig({ NODE_ENV: 'test', PROJECT_CONTEXT_ROOTS: ' adr , ,rfc' } as NodeJS.ProcessEnv);
    expect(c.projectContextRoots).toEqual(['adr', 'rfc']);
  });

  it('rejects names containing a path separator', () => {
    expect(() =>
      loadConfig({ NODE_ENV: 'test', PROJECT_CONTEXT_ROOTS: 'docs/adr' } as NodeJS.ProcessEnv),
    ).toThrow(/folder name/);
  });
});
