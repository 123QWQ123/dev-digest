import { describe, it, expect, vi } from 'vitest';
import type { GitHubClient, PathPullRef } from '@devdigest/shared';
import { buildPathHistoryQuery, parsePathHistory } from '../src/adapters/github/path-history.js';
import { aggregatePriorPrs, selectHistoryPaths } from '../src/modules/blast/domain/history.js';
import { PrHistoryService, type HistoryRepo } from '../src/modules/blast/history-service.js';
import { HISTORY_TTL_MS } from '../src/modules/blast/constants.js';
import { ConfigError, NotFoundError } from '../src/platform/errors.js';

const pr = (number: number, merged_at: string | null, author = 'a'): PathPullRef => ({
  number,
  title: `PR ${number}`,
  merged_at,
  author,
});

describe('buildPathHistoryQuery', () => {
  it('sends hostile paths only as variables, never in the query text', () => {
    const evil = 'a"){x} # ${y}';
    const { query, variables } = buildPathHistoryQuery({ owner: 'o', name: 'n' }, [evil, 'b.ts'], 10);
    expect(query).not.toContain(evil);
    expect(query).not.toContain('b.ts');
    expect(query).toContain('$p0: String!');
    expect(query).toContain('p1: history(path: $p1');
    expect(variables).toMatchObject({ owner: 'o', name: 'n', first: 10, p0: evil, p1: 'b.ts' });
  });
});

describe('parsePathHistory', () => {
  it('maps aliased results, de-duplicates per path and tolerates garbage', () => {
    const data = {
      repository: {
        defaultBranchRef: {
          target: {
            p0: {
              nodes: [
                { associatedPullRequests: { nodes: [{ number: 5, title: 'T', mergedAt: '2026-01-02T00:00:00Z', author: { login: 'x' } }] } },
                { associatedPullRequests: { nodes: [{ number: 5, title: 'T', mergedAt: '2026-01-02T00:00:00Z', author: null }] } },
                { associatedPullRequests: { nodes: [{ number: 'bad' }] } },
              ],
            },
          },
        },
      },
    };
    expect(parsePathHistory(data, ['a.ts', 'b.ts'])).toEqual([
      { path: 'a.ts', pulls: [{ number: 5, title: 'T', merged_at: '2026-01-02T00:00:00Z', author: 'x' }] },
      { path: 'b.ts', pulls: [] },
    ]);
    expect(parsePathHistory(null, ['a.ts'])).toEqual([{ path: 'a.ts', pulls: [] }]);
  });
});

describe('domain/history', () => {
  it('selects the highest-churn files, capped', () => {
    const files = [
      { path: 'a', additions: 1, deletions: 0 },
      { path: 'b', additions: 5, deletions: 5 },
      { path: 'c', additions: 3, deletions: 0 },
    ];
    expect(selectHistoryPaths(files, 2)).toEqual(['b', 'c']);
  });

  it('counts overlap per PR, drops the current PR and unmerged, orders and caps', () => {
    const out = aggregatePriorPrs(
      [
        { path: 'a', pulls: [pr(1, '2026-01-01T00:00:00Z'), pr(2, '2026-02-01T00:00:00Z'), pr(9, '2026-03-01T00:00:00Z'), pr(3, null)] },
        { path: 'b', pulls: [pr(1, '2026-01-01T00:00:00Z'), pr(4, '2026-03-01T00:00:00Z')] },
      ],
      9,
    );
    expect(out.map((i) => i.pr_number)).toEqual([1, 4, 2]);
    expect(out[0]!.files_overlap).toEqual(['a', 'b']);
    const many = aggregatePriorPrs(
      [{ path: 'a', pulls: Array.from({ length: 30 }, (_, i) => pr(i + 1, '2026-01-01T00:00:00Z')) }],
      999,
    );
    expect(many).toHaveLength(10);
  });

  it('for a merged current PR drops PRs merged after it; an open PR keeps all merged ones', () => {
    const perPath = [
      {
        path: 'a',
        pulls: [pr(1, '2026-01-01T00:00:00Z'), pr(2, '2026-02-01T00:00:00Z'), pr(3, '2026-03-01T00:00:00Z'), pr(4, '2026-04-01T00:00:00Z')],
      },
    ];
    // current = #2, merged 2026-02-01: #3 and #4 came later → not prior
    expect(aggregatePriorPrs(perPath, 2).map((i) => i.pr_number)).toEqual([1]);
    // current = #9 is open (absent from the history) → every merged PR stays
    expect(aggregatePriorPrs(perPath, 9).map((i) => i.pr_number)).toEqual([4, 3, 2, 1]);
    // current listed but not merged (null) → no cutoff
    expect(aggregatePriorPrs([{ path: 'a', pulls: [...perPath[0]!.pulls, pr(9, null)] }], 9)).toHaveLength(4);
  });
});

describe('PrHistoryService', () => {
  function build(over: { github?: () => Promise<Pick<GitHubClient, 'listPullsTouchingPaths'>>; head?: string } = {}) {
    let head = over.head ?? 'h1';
    let t = 1_000;
    const repo: HistoryRepo = {
      findPrWithRepo: vi.fn(async (_w: string, id: string) =>
        id === 'missing' ? undefined : { id, number: 7, headSha: head, owner: 'o', name: 'n' },
      ),
      listChangedFiles: vi.fn(async () => [{ path: 'a.ts', additions: 1, deletions: 1 }]),
    } as unknown as HistoryRepo;
    const listPullsTouchingPaths = vi.fn(async (_r: unknown, paths: string[]) =>
      paths.map((path) => ({ path, pulls: [pr(1, '2026-01-01T00:00:00Z'), pr(7, '2026-01-02T00:00:00Z')] })),
    );
    const log = { info: vi.fn(), warn: vi.fn() };
    const svc = new PrHistoryService(
      { github: over.github ?? (async () => ({ listPullsTouchingPaths })), log, now: () => t },
      repo,
    );
    return { svc, listPullsTouchingPaths, log, setHead: (h: string) => (head = h), advance: (ms: number) => (t += ms) };
  }

  it('returns prior PRs without the current one; 404 for an unknown PR', async () => {
    const { svc } = build();
    const out = await svc.get('ws', 'p1');
    expect(out).toMatchObject({ status: 'ok', reason: null, files_considered: 1, files_total: 1 });
    expect(out.history.map((h) => h.pr_number)).toEqual([1]);
    await expect(svc.get('ws', 'missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('caches within the TTL, refetches after it and when head_sha changes', async () => {
    const { svc, listPullsTouchingPaths, setHead, advance } = build();
    await svc.get('ws', 'p1');
    await svc.get('ws', 'p1');
    expect(listPullsTouchingPaths).toHaveBeenCalledTimes(1);
    setHead('h2');
    await svc.get('ws', 'p1');
    expect(listPullsTouchingPaths).toHaveBeenCalledTimes(2);
    advance(HISTORY_TTL_MS + 1);
    await svc.get('ws', 'p1');
    expect(listPullsTouchingPaths).toHaveBeenCalledTimes(3);
  });

  it('shares an in-flight request between concurrent callers', async () => {
    const { svc, listPullsTouchingPaths } = build();
    await Promise.all([svc.get('ws', 'p1'), svc.get('ws', 'p1')]);
    expect(listPullsTouchingPaths).toHaveBeenCalledTimes(1);
  });

  it('no token → unavailable/no_token (not an error)', async () => {
    const { svc } = build({
      github: async () => {
        throw new ConfigError('GITHUB_TOKEN is not configured');
      },
    });
    expect(await svc.get('ws', 'p1')).toMatchObject({ status: 'unavailable', reason: 'no_token', history: [] });
  });

  it('GitHub failure → unavailable/github_error, logs only the message, and is not cached', async () => {
    const boom = vi.fn().mockRejectedValueOnce(new Error('rate limited ghp_SECRET')).mockResolvedValue([]);
    const { svc, log } = build({ github: async () => ({ listPullsTouchingPaths: boom }) });
    expect(await svc.get('ws', 'p1')).toMatchObject({ status: 'unavailable', reason: 'github_error' });
    expect(log.warn).toHaveBeenCalledWith({ prId: 'p1', err: 'rate limited ghp_SECRET' }, expect.any(String));
    expect(await svc.get('ws', 'p1')).toMatchObject({ status: 'ok' });
    expect(boom).toHaveBeenCalledTimes(2);
  });
});
