import type { BriefFileRef, PrBriefRecord } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";

const SHORT_SHA_LENGTH = 7;

export function shortSha(sha: string): string {
  return sha.slice(0, SHORT_SHA_LENGTH);
}

/** The stored brief was built for another head SHA than the PR has now (AC-15). Unknown current SHA → not stale. */
export function isStale(brief: Pick<PrBriefRecord, "head_sha">, currentHeadSha: string | null | undefined): boolean {
  return !!currentHeadSha && brief.head_sha !== currentHeadSha;
}

/** Display string for a structured ref: `path`, `path:line` or `path:start-end`. Display only — never parsed back. */
export function formatRef(ref: BriefFileRef): string {
  if (ref.start_line == null) return ref.file;
  if (ref.end_line == null || ref.end_line === ref.start_line) return `${ref.file}:${ref.start_line}`;
  return `${ref.file}:${ref.start_line}-${ref.end_line}`;
}

/** Display string for a Review focus item: `file:line` or `file`. */
export function formatFocus(item: { file: string; line: number | null }): string {
  return item.line == null ? item.file : `${item.file}:${item.line}`;
}

/** Is `file` one of the PR's own changed files (exact path match, never a `path:line` string)? */
export function isChangedFile(file: string, changed: ReadonlySet<string>): boolean {
  return changed.has(file);
}

/** Where a click on a brief file reference should open Files changed. */
export interface OpenFileTarget {
  file: string;
  line: number | null;
}

/** What the PR Brief section shows, derived from the GET query and the generation state. */
export interface BriefView {
  /** The brief on screen (stays on screen across refetch / generation errors). */
  brief: PrBriefRecord | null;
  /** GET in flight with nothing cached → skeleton, no Generate. */
  loading: boolean;
  /** GET failed → alert + Retry, no Generate. */
  loadError: boolean;
  generating: boolean;
  /** POST failure other than 409. */
  generateError: Error | null;
  /** Empty state with the Generate button (no brief; GET neither loading nor failed). */
  showGenerate: boolean;
  /** Banner / risk / focus-shaped skeleton: nothing to show yet and something is in flight. */
  showSkeleton: boolean;
}

export function briefView(
  query: { data: PrBriefRecord | null | undefined; isLoading: boolean; isError: boolean },
  generation: { isGenerating: boolean; error: Error | null },
): BriefView {
  const brief = query.data ?? null;
  const loading = query.isLoading && brief === null;
  const loadError = query.isError;
  return {
    brief,
    loading,
    loadError,
    generating: generation.isGenerating,
    generateError: generation.error,
    showGenerate: brief === null && !loading && !loadError,
    showSkeleton: brief === null && (loading || generation.isGenerating),
  };
}

/** A POST that failed because no API key is configured for the brief model. */
export function isKeyMissing(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 422 && error.code === "llm_key_missing";
}
