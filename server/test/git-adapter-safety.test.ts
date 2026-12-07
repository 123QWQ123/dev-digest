import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SimpleGitClient, UnsafeClonePathError } from '../src/adapters/git/simple-git.js';

/**
 * S1 (security hardening) — the adapter's own line of defence:
 * clone paths stay inside cloneDir, and the GitHub token never lands in a
 * clone's `.git/config`.
 */

const GIT = 'git';
const run = (cwd: string, ...args: string[]) =>
  execFileSync(GIT, args, { cwd, stdio: 'pipe', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })
    .toString()
    .trim();

let work: string;
let cloneDir: string;
let upstream: string;

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'dd-git-safety-'));
  cloneDir = join(work, 'clones');
  upstream = join(work, 'upstream');
  await mkdir(upstream);
  run(upstream, 'init', '-q', '-b', 'main');
  run(upstream, 'config', 'user.email', 't@example.com');
  run(upstream, 'config', 'user.name', 't');
  await writeFile(join(upstream, 'README.md'), 'hello\n');
  run(upstream, 'add', '.');
  run(upstream, 'commit', '-q', '-m', 'init');
});

afterAll(async () => {
  await rm(work, { recursive: true, force: true });
});

describe('SimpleGitClient.clonePathFor', () => {
  const client = () => new SimpleGitClient('/tmp/dd-clones');

  it('maps owner/name under cloneDir', () => {
    expect(client().clonePathFor({ owner: 'acme', name: 'widgets' })).toBe('/tmp/dd-clones/acme/widgets');
  });

  it.each([
    { owner: '..', name: 'node_modules' },
    { owner: 'acme', name: '..' },
    { owner: '.', name: 'x' },
    { owner: 'a/b', name: 'c' },
    { owner: 'acme', name: '../../etc' },
    { owner: '', name: 'x' },
    { owner: 'acme', name: 'x\0y' },
  ])('throws for %o before touching the filesystem', (ref) => {
    expect(() => client().clonePathFor(ref)).toThrow(UnsafeClonePathError);
  });
});

describe('SimpleGitClient.clone', () => {
  it('clones with a token configured, without writing the token into .git/config', async () => {
    const token = 'ghp_TESTTOKENSHOULDNEVERPERSIST';
    const client = new SimpleGitClient(cloneDir, { getToken: async () => token });
    const { path } = await client.clone({ owner: 'acme', name: 'widgets' }, upstream, { depth: 1 });

    expect(path).toBe(join(cloneDir, 'acme', 'widgets'));
    expect(await readFile(join(path, 'README.md'), 'utf8')).toBe('hello\n');
    const config = await readFile(join(path, '.git', 'config'), 'utf8');
    expect(config).not.toContain(token);
    expect(config).not.toContain('extraHeader');
    expect(config).not.toContain('Authorization');
  });

  it('scrubs a PAT left in origin by a pre-S1 clone on the next fetch', async () => {
    const dest = join(cloneDir, 'legacy', 'repo');
    await mkdir(join(cloneDir, 'legacy'), { recursive: true });
    run(work, 'clone', '-q', upstream, dest);
    run(dest, 'remote', 'set-url', 'origin', 'https://x-access-token:ghp_OLD@github.com/legacy/repo.git');

    const client = new SimpleGitClient(cloneDir);
    // The fetch itself targets github.com and fails offline / without the
    // repo — the scrub must already have happened before that.
    await client.clone({ owner: 'legacy', name: 'repo' }, 'unused').catch(() => undefined);

    expect(run(dest, 'remote', 'get-url', 'origin')).toBe('https://github.com/legacy/repo.git');
  });

  it('never removes anything outside cloneDir for a traversal ref', async () => {
    const sentinel = join(work, 'sentinel');
    await mkdir(sentinel);
    const client = new SimpleGitClient(cloneDir);
    await expect(client.clone({ owner: '..', name: 'sentinel' }, upstream)).rejects.toThrow(UnsafeClonePathError);
    await expect(access(sentinel)).resolves.toBeUndefined();
  });
});

describe('SimpleGitClient.readFileAt', () => {
  const repo = { owner: 'acme', name: 'docs-repo' };
  const sha40 = 'a'.repeat(40);

  it.each(['main', 'HEAD', '--upload-pack=x', 'pr-1;ls', 'pr-', 'PR-1', 'abc123'])(
    'rejects ref %j before any git call',
    async (ref) => {
      // No clone exists: a rejection by the ref check proves git was never reached.
      const client = new SimpleGitClient(join(work, 'no-clones'));
      await expect(client.readFileAt(repo, ref, 'docs/plans/x.md')).rejects.toThrow('Invalid git ref');
    },
  );

  it.each(['../../etc/passwd.md', 'docs/plans/../x.md', '-flag.md', '/etc/passwd', 'src/a.ts', 'docs\\plans\\x.md'])(
    'rejects path %j before any git call',
    async (path) => {
      const client = new SimpleGitClient(join(work, 'no-clones'));
      await expect(client.readFileAt(repo, sha40, path)).rejects.toThrow('not an allowed');
    },
  );

  it('reads a plan at pr-<n> from the object store, and refuses oversized files', async () => {
    const dest = join(cloneDir, 'acme', 'docs-repo');
    await mkdir(join(dest, 'docs', 'plans'), { recursive: true });
    run(dest, 'init', '-q', '-b', 'main');
    run(dest, 'config', 'user.email', 't@example.com');
    run(dest, 'config', 'user.name', 't');
    await writeFile(join(dest, 'docs', 'plans', 'x.md'), '# plan\n');
    await writeFile(join(dest, 'docs', 'plans', 'big.md'), 'x'.repeat(300 * 1024));
    run(dest, 'add', '.');
    run(dest, 'commit', '-q', '-m', 'docs');
    run(dest, 'branch', 'pr-7');
    // working tree edit must not leak: reading is from the ref
    await writeFile(join(dest, 'docs', 'plans', 'x.md'), 'CHANGED\n');

    const client = new SimpleGitClient(cloneDir);
    expect(await client.readFileAt(repo, 'pr-7', 'docs/plans/x.md')).toBe('# plan\n');
    await expect(client.readFileAt(repo, 'pr-7', 'docs/plans/big.md')).rejects.toThrow('too large');
    await expect(client.readFileAt(repo, 'pr-7', 'docs/plans/missing.md')).rejects.toThrow();
  });
});
