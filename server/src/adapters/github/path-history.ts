import type { PathPullRef, RepoRef } from '@devdigest/shared';

/**
 * Pure GraphQL builder/parser for "which PRs touched these paths". File paths are
 * untrusted: they only ever travel as GraphQL variables ($p0, $p1, ...), never
 * interpolated into the query text.
 */

export interface PathHistoryQuery {
  query: string;
  variables: Record<string, string | number>;
}

export function buildPathHistoryQuery(
  repo: RepoRef,
  paths: string[],
  perPath: number,
): PathHistoryQuery {
  const variables: Record<string, string | number> = {
    owner: repo.owner,
    name: repo.name,
    first: Math.max(1, Math.floor(perPath)),
  };
  const decls: string[] = [];
  const fields: string[] = [];
  paths.forEach((path, i) => {
    variables[`p${i}`] = path;
    decls.push(`$p${i}: String!`);
    fields.push(
      `p${i}: history(path: $p${i}, first: $first) { nodes { associatedPullRequests(first: 1) { nodes { number title mergedAt author { login } } } } }`,
    );
  });
  const query = `query PathHistory($owner: String!, $name: String!, $first: Int!${decls.length ? ', ' + decls.join(', ') : ''}) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { target { ... on Commit { ${fields.join(' ')} } } }
  }
}`;
  return { query, variables };
}

interface RawPr {
  number?: unknown;
  title?: unknown;
  mergedAt?: unknown;
  author?: { login?: unknown } | null;
}

/** Tolerant parser: anything malformed yields an empty list for that path. */
export function parsePathHistory(
  data: unknown,
  paths: string[],
): { path: string; pulls: PathPullRef[] }[] {
  const target = (
    data as { repository?: { defaultBranchRef?: { target?: Record<string, unknown> } | null } | null }
  )?.repository?.defaultBranchRef?.target;
  return paths.map((path, i) => {
    const nodes = (target?.[`p${i}`] as { nodes?: unknown } | undefined)?.nodes;
    const pulls: PathPullRef[] = [];
    const seen = new Set<number>();
    if (Array.isArray(nodes)) {
      for (const commit of nodes) {
        const prs = (commit as { associatedPullRequests?: { nodes?: unknown } })
          ?.associatedPullRequests?.nodes;
        if (!Array.isArray(prs)) continue;
        for (const pr of prs as RawPr[]) {
          if (typeof pr?.number !== 'number' || seen.has(pr.number)) continue;
          seen.add(pr.number);
          pulls.push({
            number: pr.number,
            title: typeof pr.title === 'string' ? pr.title : '',
            merged_at: typeof pr.mergedAt === 'string' ? pr.mergedAt : null,
            author: typeof pr.author?.login === 'string' ? pr.author.login : 'unknown',
          });
        }
      }
    }
    return { path, pulls };
  });
}
