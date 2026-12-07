import type { PrIntent } from '@devdigest/shared';
import type { StoredIntent } from './repository.js';

/** Stored intent → API contract; `stale` = derived for an older head than the PR's current one. */
export function toPrIntent(stored: StoredIntent, currentHeadSha: string): PrIntent {
  return {
    pr_id: stored.prId,
    intent: stored.summary,
    in_scope: stored.inScope,
    out_of_scope: stored.outOfScope,
    head_sha: stored.headSha,
    derived_at: stored.derivedAt.toISOString(),
    confidence: stored.confidence,
    sources: stored.sources,
    provider: stored.provider,
    model: stored.model,
    stale: stored.headSha !== currentHeadSha,
  };
}

/** Cap a text to `max` chars; reports whether it was cut. */
export function capText(text: string, max: number): { text: string; truncated: boolean } {
  return text.length > max ? { text: text.slice(0, max), truncated: true } : { text, truncated: false };
}

/** Commit messages → one capped block, subject line + first body line each. */
export function commitsBlock(messages: string[], maxCommits: number, maxChars: number): string {
  const lines = messages.slice(0, maxCommits).map((m) => `- ${m.trim().split('\n').slice(0, 2).join(' / ')}`);
  return capText(lines.join('\n'), maxChars).text;
}
