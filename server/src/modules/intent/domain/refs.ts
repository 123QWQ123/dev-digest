import { MAX_DOCS, MAX_EXTERNAL_HOSTS, MAX_ISSUES } from '../constants.js';

/**
 * Pure parsing of references found in a PR body: linked issues and plan/spec
 * files. SECURITY: PR text is attacker-controlled. Paths pass a strict
 * allowlist before they ever reach git; external URLs are reduced to a HOST
 * (never the full URL — it may carry tokens) and are never fetched.
 */

export interface IssueRefs {
  /** `closes|fixes|resolves #N` (max 3). */
  strong: number[];
  /** First bare `#N`, only when there is no strong reference. */
  weak: number | null;
}

const STRONG_ISSUE = /\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\b[\s:]+#(\d{1,9})\b/gi;
const BARE_ISSUE = /(?:^|[^\w&/#])#(\d{1,9})\b/;

export function parseIssueRefs(body: string): IssueRefs {
  const strong: number[] = [];
  for (const m of body.matchAll(STRONG_ISSUE)) {
    const n = Number(m[1]);
    if (!strong.includes(n)) strong.push(n);
    if (strong.length >= MAX_ISSUES) break;
  }
  if (strong.length > 0) return { strong, weak: null };
  const bare = body.match(BARE_ISSUE);
  return { strong: [], weak: bare?.[1] ? Number(bare[1]) : null };
}

export type DocKind = 'plan' | 'spec';
export interface DocRef {
  kind: DocKind;
  path: string;
}

const MAX_PATH_LEN = 200;
const SAFE_CHARS = /^[A-Za-z0-9._/-]+$/;
const PLAN_RE = /^docs\/plans\/[A-Za-z0-9._-]+\.md$/;
const SPEC_RE = /^(?:[A-Za-z0-9._-]+\/specs|e2e\/docs\/specs)\/[A-Za-z0-9._-]+\.md$/;

/**
 * Allowlisted plan/spec path → its kind, else null. Rejects traversal (`..`,
 * `.`), absolute or option-like paths (`/…`, `-…`), backslashes, NUL, `:` and
 * anything outside `[A-Za-z0-9._/-]`.
 */
export function classifyDocPath(path: string): DocKind | null {
  if (path.length === 0 || path.length > MAX_PATH_LEN) return null;
  if (path.startsWith('/') || path.startsWith('-')) return null;
  if (!SAFE_CHARS.test(path)) return null;
  const segments = path.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return null;
  if (PLAN_RE.test(path)) return 'plan';
  if (SPEC_RE.test(path)) return 'spec';
  return null;
}

export interface DocRefs {
  docs: DocRef[];
  /** Hosts only, never full URLs. */
  external: string[];
}

const URL_RE = /https?:\/\/[^\s)>\]"'`<]+/gi;
const REL_PATH_RE = /(?:^|[\s(`'"[])((?:[A-Za-z0-9._-]+\/)+[A-Za-z0-9._-]+\.md)(?=$|[\s)`'"\],.:;!?])/g;

export function parseDocRefs(body: string, repo: { owner: string; name: string }): DocRefs {
  const docs: DocRef[] = [];
  const external: string[] = [];
  const addDoc = (path: string) => {
    const kind = classifyDocPath(path);
    if (!kind || docs.length >= MAX_DOCS || docs.some((d) => d.path === path)) return;
    docs.push({ kind, path });
  };
  const addHost = (host: string) => {
    if (external.length < MAX_EXTERNAL_HOSTS && !external.includes(host)) external.push(host);
  };

  for (const raw of body.match(URL_RE) ?? []) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    const host = url.hostname.toLowerCase();
    if (host === 'github.com') {
      const [owner, name, kind, , ...rest] = url.pathname.split('/').filter(Boolean);
      const sameRepo =
        owner?.toLowerCase() === repo.owner.toLowerCase() &&
        name?.toLowerCase() === repo.name.toLowerCase();
      if (sameRepo) {
        // Same-repo blob URL → its path is read at the PR head (the URL's ref is ignored).
        if (kind === 'blob' && rest.length > 0) {
          let decoded: string;
          try {
            decoded = decodeURIComponent(rest.join('/'));
          } catch {
            continue;
          }
          addDoc(decoded);
        }
        continue;
      }
    }
    addHost(host);
  }

  const withoutUrls = body.replace(URL_RE, ' ');
  for (const m of withoutUrls.matchAll(REL_PATH_RE)) {
    if (m[1]) addDoc(m[1]);
  }
  return { docs, external };
}
