import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtemp, mkdir, writeFile, symlink, rm, chmod, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FsProjectDocsSource, createLimiter } from '../src/adapters/docs/index.js';
import { loadConfig } from '../src/platform/config.js';

describe('FsProjectDocsSource', () => {
  let base: string;
  let clone: string;
  const src = new FsProjectDocsSource();

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'docs-source-'));
    clone = join(base, 'clone');
    for (const d of ['server/specs', 'node_modules/x/docs', 'vendor/docs', '.git/docs', 'docs', 'dist/docs', 'client/build/specs', 'client/.next/docs']) {
      await mkdir(join(clone, d), { recursive: true });
    }
    await writeFile(join(clone, 'server/specs/a.md'), '# a');
    await writeFile(join(clone, 'node_modules/x/docs/b.md'), '# b');
    await writeFile(join(clone, 'vendor/docs/c.md'), '# c');
    await writeFile(join(clone, '.git/docs/d.md'), '# d');
    await writeFile(join(clone, 'dist/docs/e.md'), '# e');
    await writeFile(join(clone, 'client/build/specs/f.md'), '# f');
    await writeFile(join(clone, 'client/.next/docs/g.md'), '# g');
    await writeFile(join(base, 'outside.md'), 'SECRET');
    await symlink('../../outside.md', join(clone, 'docs/evil.md'));
    await writeFile(join(clone, 'docs/bin.md'), Buffer.from([0x23, 0x00, 0xff, 0xfe, 0x41]));
    await writeFile(join(clone, 'docs/big.md'), 'x'.repeat(3 * 1024 * 1024));
    await writeFile(join(clone, 'docs/notes.txt'), 'not markdown');
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('AC-1: excludes .git, node_modules, vendor, dist, build, .next and symlinks; lists only regular .md files', async () => {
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

describe('FsProjectDocsSource: R3 regressions', () => {
  let base: string;
  let clone: string;
  const src = new FsProjectDocsSource();

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'docs-source-r3-'));
    clone = join(base, 'clone');
    await mkdir(join(clone, 'docs'), { recursive: true });
    await mkdir(join(clone, '.git'), { recursive: true });
    await mkdir(join(clone, 'real/docs'), { recursive: true });
    await writeFile(join(clone, '.git/config'), '[core]\nSECRET-IN-GIT-CONFIG');
    await writeFile(join(clone, 'docs/plain.md'), '# plain');
    await writeFile(join(clone, 'real/docs/inner.md'), '# inner');
    // Links that stay INSIDE the clone: the old read followed them.
    await symlink('../.git/config', join(clone, 'docs/guide.md'));
    await symlink('plain.md', join(clone, 'docs/alias.md'));
    await symlink('real', join(clone, 'linked'));
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('R3-1: read() returns null for a symlink whose target stays inside the clone, even into .git', async () => {
    expect(await src.read(clone, 'docs/guide.md')).toBeNull();
    expect(await src.read(clone, 'docs/alias.md')).toBeNull();
    expect(await src.read(clone, 'linked/docs/inner.md')).toBeNull(); // symlinked directory on the path
    expect(await src.read(clone, 'docs/plain.md')).toBe('# plain');
    expect(await src.read(clone, 'real/docs/inner.md')).toBe('# inner');
  });

  it('R3-3: the concurrent listing returns the same sorted set (no links, no excluded folders)', async () => {
    const many = join(clone, 'wide');
    for (let i = 0; i < 60; i++) {
      await mkdir(join(many, `d${String(i).padStart(2, '0')}`), { recursive: true });
      await writeFile(join(many, `d${String(i).padStart(2, '0')}/f.md`), `# ${i}`);
    }
    const paths = (await src.listMarkdown(clone)).map((f) => f.path);
    expect(paths).toEqual([...paths].sort());
    expect(paths).toContain('docs/plain.md');
    expect(paths).toContain('real/docs/inner.md');
    expect(paths.filter((p) => p.startsWith('wide/'))).toHaveLength(60);
    expect(paths).not.toContain('docs/guide.md');
    expect(paths).not.toContain('docs/alias.md');
    expect(paths.some((p) => p.startsWith('linked/') || p.startsWith('.git/'))).toBe(false);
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

describe('FsProjectDocsSource: R5-5 stat→read race', () => {
  let base: string;
  let clone: string;

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'docs-source-r5-'));
    clone = join(base, 'clone');
    await mkdir(join(clone, 'docs'), { recursive: true });
    await writeFile(join(clone, 'docs/plain.md'), '# plain');
    await writeFile(join(clone, 'docs/swap.md'), '# original');
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('R5-5: a file swapped for a symlink after the stat check is not followed', async () => {
    const src = new FsProjectDocsSource();
    const realStat = src.statMarkdown.bind(src);
    vi.spyOn(src, 'statMarkdown').mockImplementation(async (root, rel) => {
      const info = await realStat(root, rel);
      // the race window: the checked regular file becomes an in-clone symlink
      await unlink(join(clone, 'docs/swap.md'));
      await symlink('plain.md', join(clone, 'docs/swap.md'));
      return info;
    });
    expect(await src.read(clone, 'docs/swap.md')).toBeNull();
    vi.restoreAllMocks();
  });

  it('R5-5: a regular file still reads normally', async () => {
    expect(await new FsProjectDocsSource().read(clone, 'docs/plain.md')).toBe('# plain');
  });
});

describe('createLimiter', () => {
  it('R1-4: never runs more than the cap, even when a caller arrives right after a release', async () => {
    const limit = createLimiter(2);
    let running = 0;
    let peak = 0;
    const releases: Array<() => void> = [];
    const task = () =>
      limit(async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise<void>((r) => releases.push(r));
        running--;
      });
    const first = [task(), task(), task()]; // third waits
    await new Promise((r) => setImmediate(r));
    expect(running).toBe(2);
    releases.shift()!(); // release one slot; the waiter must inherit it
    const late = task(); // synchronous caller right after the release
    await new Promise((r) => setImmediate(r));
    expect(peak).toBeLessThanOrEqual(2);
    expect(running).toBe(2);
    while (releases.length) {
      releases.shift()!();
      await new Promise((r) => setImmediate(r));
    }
    await Promise.all([...first, late]);
    expect(peak).toBe(2);
  });
});
