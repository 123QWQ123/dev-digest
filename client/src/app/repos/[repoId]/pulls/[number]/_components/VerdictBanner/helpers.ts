import type { FindingRecord } from "@devdigest/shared";

/** Blockers of a review = open (not dismissed) CRITICAL findings. */
export function countBlockers(findings: Pick<FindingRecord, "severity" | "dismissed_at">[]): number {
  return findings.filter((f) => f.severity === "CRITICAL" && !f.dismissed_at).length;
}
