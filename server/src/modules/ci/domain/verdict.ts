import type { CiResultArtifact, CiVerdict } from '@devdigest/shared';

/** What the CI Runs table shows for one finished run. */
export function deriveCiVerdict(
  conclusion: string | null,
  artifact: Pick<CiResultArtifact, 'findings_count'> | null,
): CiVerdict {
  if (!artifact) return 'no_result';
  if (conclusion === 'success') return artifact.findings_count === 0 ? 'no_findings' : 'passed';
  return 'blocked';
}

/** Only succeeded / failed runs are ingested; skipped (fork) and cancelled runs are ignored. */
export function isIngestableConclusion(conclusion: string | null): boolean {
  return conclusion === 'success' || conclusion === 'failure';
}
