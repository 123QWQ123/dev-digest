import { describe, it, expect } from 'vitest';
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
