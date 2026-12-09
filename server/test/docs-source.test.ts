import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, symlink, rm, chmod } from 'node:fs/promises';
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

describe('FsProjectDocsSource: R1 regressions', () => {
  let base: string;
  let clone: string;
  const src = new FsProjectDocsSource();

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'docs-source-r1-'));
    clone = join(base, 'clone');
    await mkdir(join(clone, 'docs/locked'), { recursive: true });
    await mkdir(join(clone, 'specs'), { recursive: true });
    await writeFile(join(clone, 'docs/replacement.md'), 'broken glyph \uFFFD stays readable');
    await writeFile(join(clone, 'docs/bom.md'), '\uFEFF# with bom');
    await writeFile(join(clone, 'docs/badutf8.md'), Buffer.from([0x23, 0x20, 0xc3, 0x28]));
    await writeFile(join(clone, 'docs/locked/hidden.md'), '# hidden');
    await writeFile(join(base, 'outside.md'), 'SECRET');
    await symlink('../outside.md', join(clone, 'specs/link.md'));
    await chmod(join(clone, 'docs/locked'), 0o000);
  });

  afterAll(async () => {
    await chmod(join(clone, 'docs/locked'), 0o755);
    await rm(base, { recursive: true, force: true });
  });

  it('R1-3: valid UTF-8 containing U+FFFD is readable; invalid bytes are not', async () => {
    expect(await src.read(clone, 'docs/replacement.md')).toBe('broken glyph \uFFFD stays readable');
    expect(await src.read(clone, 'docs/bom.md')).toBe('\uFEFF# with bom');
    expect(await src.read(clone, 'docs/badutf8.md')).toBeNull();
  });

  it('R1-4: an unreadable subfolder is skipped, the rest is listed; an unreadable root still throws', async () => {
    const paths = (await src.listMarkdown(clone)).map((f) => f.path).sort();
    expect(paths).toEqual(['docs/badutf8.md', 'docs/bom.md', 'docs/replacement.md']);
    await expect(src.listMarkdown(join(base, 'nope'))).rejects.toThrow();
  });

  it('R1-4: statMarkdown answers for one regular file without a walk and refuses links, escapes and non-files', async () => {
    const info = await src.statMarkdown(clone, 'docs/bom.md');
    expect(info?.path).toBe('docs/bom.md');
    expect(info?.size).toBeGreaterThan(0);
    for (const rel of ['specs/link.md', 'docs/missing.md', 'docs', '../outside.md', 'docs/../../outside.md', '/etc/x.md', 'docs/bom.txt', 'docs/../docs/bom.md', 'docs/./bom.md', 'docs//bom.md']) {
      expect(await src.statMarkdown(clone, rel)).toBeNull();
    }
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
