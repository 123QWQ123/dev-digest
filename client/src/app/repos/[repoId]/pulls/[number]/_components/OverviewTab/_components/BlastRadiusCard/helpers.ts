import type { BlastDegradedReason, BlastRadiusReport, DownstreamImpactReport } from "@devdigest/shared";
import { githubBlobUrl } from "@/lib/github-urls";
import { RESYNCABLE_REASONS } from "./constants";

export function canResync(reason: BlastDegradedReason | null): boolean {
  return reason !== null && RESYNCABLE_REASONS.includes(reason);
}

/** Link to the caller's line on GitHub. Line numbers come from the index, so the link pins
    `indexed_sha` (falling back to the PR head when the report carries none). */
export function callerHref(
  repoFullName: string | null,
  indexedSha: string | null,
  headSha: string,
  file: string,
  line: number,
): string | null {
  if (!repoFullName) return null;
  return githubBlobUrl(repoFullName, indexedSha ?? headSha, file, line);
}

/** Changed symbols that exist but were not listed (the server caps `changed_symbols`). */
export function unlistedSymbols(report: Pick<BlastRadiusReport, "stats" | "changed_symbols">): number {
  return Math.max(0, report.stats.symbols - report.changed_symbols.length);
}

export function groupKey(g: Pick<DownstreamImpactReport, "file" | "symbol">): string {
  return `${g.file}::${g.symbol}`;
}
