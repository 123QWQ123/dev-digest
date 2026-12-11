import type { ContextDocType, ContextOwnerKind, ProjectContextEntry } from '@devdigest/shared';
import { EXCLUDED_DIRS } from './constants.js';

/** Pure project-context rules: no I/O. */

function dirSegments(path: string): string[] {
  const parts = path.split('/');
  parts.pop();
  return parts;
}

/** A context doc is a `.md` file with an ancestor folder named in `roots`, outside excluded dirs. */
export function isContextDoc(path: string, roots: readonly string[]): boolean {
  if (!path.endsWith('.md')) return false;
  const dirs = dirSegments(path);
  if (dirs.some((d) => EXCLUDED_DIRS.includes(d))) return false;
  return dirs.some((d) => roots.includes(d));
}

/** Type = the nearest ancestor folder that is a root; `null` when the path is not under any root. */
export function docTypeFor(path: string, roots: readonly string[]): ContextDocType | null {
  const dirs = dirSegments(path);
  for (let i = dirs.length - 1; i >= 0; i -= 1) {
    const d = dirs[i]!;
    if (roots.includes(d) && (d === 'specs' || d === 'docs' || d === 'insights')) return d;
  }
  // A custom root has no dedicated type: classify it as a general doc.
  return dirs.some((d) => roots.includes(d)) ? 'docs' : null;
}

export interface OwnerDocs {
  name: string;
  paths: readonly string[];
}

export interface SourcedDoc {
  path: string;
  source: { kind: ContextOwnerKind; name: string };
}

/** Agent docs first, then each skill's docs in skill order; a repeated path keeps its first position. */
export function resolveEffective(agent: OwnerDocs | null, skills: readonly OwnerDocs[]): SourcedDoc[] {
  const seen = new Set<string>();
  const out: SourcedDoc[] = [];
  const push = (owner: OwnerDocs, kind: ContextOwnerKind): void => {
    for (const path of owner.paths) {
      if (seen.has(path)) continue;
      seen.add(path);
      out.push({ path, source: { kind, name: owner.name } });
    }
  };
  if (agent) push(agent, 'agent');
  for (const s of skills) push(s, 'skill');
  return out;
}

export interface EntryInput extends SourcedDoc {
  tokens: number;
  missing: boolean;
}

/**
 * Status of each doc, in order. There is no token cap (SPEC-01 rev 6): every readable doc is
 * `included`; an unreadable or vanished one is `missing` with 0 tokens.
 */
export function toEntries(docs: readonly EntryInput[]): ProjectContextEntry[] {
  return docs.map((d) => {
    const base = { path: d.path, source: d.source };
    return d.missing
      ? { ...base, tokens: 0, status: 'missing' as const }
      : { ...base, tokens: d.tokens, status: 'included' as const };
  });
}

/** Total tokens of the non-missing items. */
export function sumTokens(items: readonly { tokens: number; missing: boolean }[]): number {
  return items.reduce((acc, i) => (i.missing ? acc : acc + i.tokens), 0);
}

export type ReindexDecision =
  | { kind: 'join'; jobId: string }
  | { kind: 'throttled'; retryAfterS: number }
  | { kind: 'start' };

export interface ReindexInput {
  /** Id of a queued/running resync job of the repo, if any. */
  activeJobId: string | null;
  /** When this instance last started a reindex of the repo (ms), if ever. */
  lastStartMs: number | null;
  nowMs: number;
  windowMs: number;
}

/**
 * Join a running resync job first (AC-17), else throttle a start inside the window (AC-23),
 * else start. `retryAfterS` is the remaining time rounded up, at least 1.
 */
export function decideReindex(input: ReindexInput): ReindexDecision {
  if (input.activeJobId) return { kind: 'join', jobId: input.activeJobId };
  if (input.lastStartMs !== null) {
    const remaining = input.windowMs - (input.nowMs - input.lastStartMs);
    if (remaining > 0) return { kind: 'throttled', retryAfterS: Math.max(1, Math.ceil(remaining / 1000)) };
  }
  return { kind: 'start' };
}
