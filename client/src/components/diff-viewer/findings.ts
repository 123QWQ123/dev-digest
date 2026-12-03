/* Pure helpers for review findings shown on the diff (Files changed tab).
   React-free. The "latest round" rule is owned by the server: GET /pulls/:id/smart-diff
   returns `round_review_ids`, and the cards are picked by those ids (no client copy). */
import type {
  FindingActionKind,
  FindingRecord,
  ReviewRecord,
  Severity,
} from "@devdigest/shared";
import { lineKey } from "./comments";
import { SEV_RANK } from "./constants";

/** What the viewer needs to render review findings on the diff. */
export interface DiffFindingsApi {
  /** Latest round, all (incl. dismissed) — rendered as cards. */
  findings: FindingRecord[];
  /** From the Smart Diff (counted findings only) — dots/stripes; null = not loaded. */
  fileFindingLines: Map<string, number[]> | null;
  /** Same toggle as the GitHub comments. */
  showFindings: boolean;
  pending: boolean;
  onAction: (findingId: string, action: FindingActionKind) => void;
  /** For the cards' github.com file links (same as the Agent runs tab); null = no link. */
  repoFullName?: string | null;
  headSha?: string | null;
}

/** Findings of the reviews in the server-chosen round (`round_review_ids`), in round order. */
export function roundFindings(
  reviews: readonly ReviewRecord[],
  roundReviewIds: readonly string[],
): FindingRecord[] {
  const byId = new Map(reviews.map((r) => [r.id, r]));
  return roundReviewIds.flatMap((id) => byId.get(id)?.findings ?? []);
}

/** Has a review run? The server's round decides; before it loads, any stored review counts. */
export function reviewRanFor(
  reviews: readonly ReviewRecord[],
  roundReviewIds: readonly string[] | undefined,
): boolean {
  return roundReviewIds ? roundReviewIds.length > 0 : reviews.some((r) => r.kind === "review");
}

/** A dismissed finding is muted: no dot, no stripe, not counted. */
export function isCounted(f: FindingRecord): boolean {
  return !f.dismissed_at;
}

export function findingsByPath(findings: readonly FindingRecord[]): Map<string, FindingRecord[]> {
  const out = new Map<string, FindingRecord[]>();
  for (const f of findings) {
    const list = out.get(f.file) ?? [];
    list.push(f);
    out.set(f.file, list);
  }
  return out;
}

/** The diff-line key a finding is anchored on (new side). */
export function findingKey(f: FindingRecord): string | null {
  return lineKey("RIGHT", f.start_line);
}

/** Split a file's findings into those on a rendered line (keyed) and the rest. */
export function partitionFindings(
  fileFindings: readonly FindingRecord[],
  renderedKeys: ReadonlySet<string>,
): { byKey: Map<string, FindingRecord[]>; unanchored: FindingRecord[] } {
  const byKey = new Map<string, FindingRecord[]>();
  const unanchored: FindingRecord[] = [];
  for (const f of fileFindings) {
    const key = findingKey(f);
    if (key && renderedKeys.has(key)) {
      const list = byKey.get(key) ?? [];
      list.push(f);
      byKey.set(key, list);
    } else {
      unanchored.push(f);
    }
  }
  return { byKey, unanchored };
}

/** Most severe severity among the COUNTED findings, or null when there are none. */
export function topSeverity(findings: readonly FindingRecord[]): Severity | null {
  let top: Severity | null = null;
  for (const f of findings) {
    if (!isCounted(f)) continue;
    if (top === null || SEV_RANK[f.severity] > SEV_RANK[top]) top = f.severity;
  }
  return top;
}
