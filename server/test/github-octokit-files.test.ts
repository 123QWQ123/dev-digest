import { describe, it, expect, vi, afterEach } from 'vitest';
import { Octokit } from 'octokit';
import { OctokitGitHubClient } from '../src/adapters/github/octokit.js';

const json = (body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers },
  });

function clientWithFetch(fetch: typeof globalThis.fetch): OctokitGitHubClient {
  const c = new OctokitGitHubClient('t');
  (c as unknown as { octokit: Octokit }).octokit = new Octokit({ auth: 't', request: { fetch } });
  return c;
}

describe('AC-46: PR files are paginated beyond 100', () => {
  it('AC-46: getPullRequest returns all 250 files across 3 pages', async () => {
    const calls: string[] = [];
    const fetch = (async (input: string | URL | Request) => {
      const url = new URL(String(input));
      calls.push(url.pathname + url.search);
      if (url.pathname.endsWith('/files') || url.pathname.endsWith('/commits')) {
        const page = Number(url.searchParams.get('page') ?? '1');
        const isFiles = url.pathname.endsWith('/files');
        const total = isFiles ? 250 : 1;
        const from = (page - 1) * 100;
        const items = Array.from({ length: Math.max(0, Math.min(100, total - from)) }, (_, i) =>
          isFiles
            ? { filename: `f${from + i}.ts`, additions: 1, deletions: 0 }
            : { sha: `c${from + i}`, commit: { message: 'm', author: { name: 'a' } } },
        );
        const hasNext = from + 100 < total;
        const next = new URL(url);
        next.searchParams.set('page', String(page + 1));
        return json(items, hasNext ? { link: `<${next.toString()}>; rel="next"` } : {});
      }
      return json({
        number: 1, title: 't', user: { login: 'u' }, head: { ref: 'h', sha: 'abc' }, base: { ref: 'main' },
        additions: 250, deletions: 0, changed_files: 250, state: 'open', merged_at: null,
        created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', body: null,
      });
    }) as typeof globalThis.fetch;

    const detail = await clientWithFetch(fetch).getPullRequest({ owner: 'o', name: 'r' }, 1);
    expect(detail.files).toHaveLength(250);
    expect(detail.files[249]!.path).toBe('f249.ts');
    expect(calls.filter((c) => c.includes('/files'))).toHaveLength(3);
  });
});

describe('R1-5: stats backfill uses a header-only fetch', () => {
  it('R1-5: getPullRequestStats makes a single pulls.get request (no files / commits)', async () => {
    const calls: string[] = [];
    const fetch = (async (input: string | URL | Request) => {
      calls.push(new URL(String(input)).pathname);
      return json({ additions: 5, deletions: 2, changed_files: 3 });
    }) as typeof globalThis.fetch;
    const stats = await clientWithFetch(fetch).getPullRequestStats({ owner: 'o', name: 'r' }, 1);
    expect(stats).toEqual({ additions: 5, deletions: 2, files_count: 3 });
    expect(calls).toEqual(['/repos/o/r/pulls/1']);
  });
});

const PR_HEADER = {
  number: 1, title: 't', user: { login: 'u' }, head: { ref: 'h', sha: 'abc' }, base: { ref: 'main' },
  additions: 1, deletions: 0, changed_files: 1, state: 'open', merged_at: null,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', body: null,
};

describe('R2-1 / R2-2: per-page deadline and abort', () => {
  afterEach(() => vi.useRealTimers());

  it('R2-1: a large PR whose total fetch time exceeds 30 s still imports (deadline is per page)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fetch = (async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/files')) {
        await new Promise((r) => setTimeout(r, 20_000)); // each page is healthy, the sum is 60 s
        const page = Number(url.searchParams.get('page') ?? '1');
        const items = Array.from({ length: page < 3 ? 100 : 5 }, (_, i) => ({
          filename: `f${page}-${i}.ts`, additions: 1, deletions: 0,
        }));
        return json(items);
      }
      if (url.pathname.endsWith('/commits')) return json([]);
      return json(PR_HEADER);
    }) as typeof globalThis.fetch;

    const p = clientWithFetch(fetch).getPullRequest({ owner: 'o', name: 'r' }, 1);
    await vi.advanceTimersByTimeAsync(70_000);
    const detail = await p;
    expect(detail.files).toHaveLength(205);
  });

  it('R2-2: a timed-out request is aborted and nothing further is requested', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const signals: AbortSignal[] = [];
    const paths: string[] = [];
    const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      if (!init!.signal!.aborted) paths.push(url.pathname); // requests that would really hit the network
      if (url.pathname.endsWith('/files')) {
        signals.push(init!.signal!);
        return new Promise<Response>((_, reject) => {
          if (init!.signal!.aborted) return reject(new Error('aborted'));
          init!.signal!.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
        });
      }
      return json(PR_HEADER);
    }) as typeof globalThis.fetch;

    const p = clientWithFetch(fetch).getPullRequest({ owner: 'o', name: 'r' }, 1);
    const settled = expect(p).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(5_000); // let octokit's throttling plugin dispatch the requests
    await vi.advanceTimersByTimeAsync(31_000);
    await settled;
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((sig) => sig.aborted)).toBe(true);
    const seen = paths.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(paths).toHaveLength(seen); // no second pagination started, nothing keeps fetching
  });

  it('R3-1: an overall deadline aborts the in-flight page and stops further pages', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const signals: AbortSignal[] = [];
    const paths: string[] = [];
    const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/files')) {
        if (!init!.signal!.aborted) paths.push(url.search);
        signals.push(init!.signal!);
        // every page is healthy (20 s < per-page deadline) and always full, so pagination never ends on its own
        return new Promise<Response>((resolve, reject) => {
          const t = setTimeout(
            () => resolve(json(Array.from({ length: 100 }, (_, i) => ({ filename: `f${i}.ts`, additions: 1, deletions: 0 })))),
            20_000,
          );
          init!.signal!.addEventListener('abort', () => (clearTimeout(t), reject(new Error('aborted'))), { once: true });
        });
      }
      return json(PR_HEADER);
    }) as typeof globalThis.fetch;

    const p = clientWithFetch(fetch).getPullRequest({ owner: 'o', name: 'r' }, 1);
    const settled = expect(p).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(5_000); // let octokit's throttling plugin dispatch the requests
    await vi.advanceTimersByTimeAsync(200_000);
    await settled;
    expect(paths.length).toBeGreaterThan(1);
    expect(signals.at(-1)!.aborted).toBe(true);
    const seen = paths.length;
    await vi.advanceTimersByTimeAsync(300_000);
    expect(paths).toHaveLength(seen);
  });
});
