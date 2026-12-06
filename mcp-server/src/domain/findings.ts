import type { FindingRecord, ReviewRecord, RunSummary, Severity } from '@devdigest/shared';
import {
  LIMITS,
  type ConciseFinding,
  type FindingState,
  type RunOutput,
  type SeverityCounts,
} from './schemas.js';
import { sanitize } from './text.js';

const RANK: Record<Severity, number> = { CRITICAL: 0, WARNING: 1, SUGGESTION: 2 };

export interface ProjectionOptions {
  repo: string;
  pr: number;
  minSeverity: Severity;
  limit: number;
  detail: 'concise' | 'full';
}

/** The part of a run the projection needs (a full RunSummary or a just-started run stub). */
export type RunLike = Pick<
  RunSummary,
  'run_id' | 'agent_id' | 'agent_name' | 'status' | 'duration_ms' | 'cost_usd' | 'score'
>;

export function countBySeverity(findings: readonly Pick<FindingRecord, 'severity'>[]): SeverityCounts {
  const counts: SeverityCounts = { critical: 0, warning: 0, suggestion: 0 };
  for (const f of findings) {
    if (f.severity === 'CRITICAL') counts.critical += 1;
    else if (f.severity === 'WARNING') counts.warning += 1;
    else counts.suggestion += 1;
  }
  return counts;
}

export function findingState(f: Pick<FindingRecord, 'accepted_at' | 'dismissed_at'>): FindingState {
  if (f.dismissed_at) return 'dismissed';
  if (f.accepted_at) return 'accepted';
  return 'open';
}

/** CRITICAL > WARNING > SUGGESTION, then file, then line. */
export function compareFindings(a: FindingRecord, b: FindingRecord): number {
  return (
    RANK[a.severity] - RANK[b.severity] ||
    a.file.localeCompare(b.file) ||
    a.start_line - b.start_line ||
    a.end_line - b.end_line
  );
}

function toConcise(f: FindingRecord, detail: 'concise' | 'full'): ConciseFinding {
  const base: ConciseFinding = {
    severity: f.severity,
    category: f.category,
    title: sanitize(f.title, LIMITS.title),
    file: sanitize(f.file, LIMITS.file),
    start_line: f.start_line,
    end_line: f.end_line,
    scope: f.scope,
    state: findingState(f),
  };
  if (detail === 'full') {
    base.rationale = sanitize(f.rationale, LIMITS.rationale);
    if (f.suggestion) base.suggestion = sanitize(f.suggestion, LIMITS.suggestion);
    base.confidence = f.confidence;
  }
  return base;
}

/** The effective limit: `full` detail is capped lower to keep the output small. */
export function effectiveLimit(limit: number, detail: 'concise' | 'full'): number {
  const cap = detail === 'full' ? LIMITS.maxFindingsFull : LIMITS.maxFindings;
  return Math.max(1, Math.min(limit, cap));
}

/**
 * Shared projection for run_agent_on_pr and get_findings.
 * `counts` cover ALL findings of the review; `findings` is filtered by severity, sorted and limited.
 * `review` is null while the run is still running (or when a done run has no stored review).
 */
export function toRunOutput(
  run: RunLike,
  review: ReviewRecord | null,
  opts: ProjectionOptions,
): RunOutput {
  const all = review?.findings ?? [];
  const matching = all
    .filter((f) => RANK[f.severity] <= RANK[opts.minSeverity])
    .sort(compareFindings);
  const limit = effectiveLimit(opts.limit, opts.detail);
  const page = matching.slice(0, limit).map((f) => toConcise(f, opts.detail));
  const status = run.status === 'done' ? 'done' : 'running';

  const out: RunOutput = {
    run_id: run.run_id,
    status,
    repo: opts.repo,
    pr: opts.pr,
    agent_id: run.agent_id,
    agent_name: run.agent_name ? sanitize(run.agent_name, LIMITS.agentName) : null,
    verdict: review?.verdict ?? null,
    score: review?.score ?? run.score,
    summary: review?.summary ? sanitize(review.summary, LIMITS.summary) : null,
    counts: countBySeverity(all),
    findings: page,
    returned: page.length,
    total_matching: matching.length,
    truncated: page.length < matching.length,
    duration_ms: run.duration_ms,
    cost_usd: run.cost_usd,
  };
  if (status === 'running') {
    out.next_step = 'Call get_findings with repo, pr and this run_id in ~1 minute';
  } else if (out.truncated) {
    out.next_step = 'Call get_findings with a higher limit or min_severity CRITICAL to narrow the list';
  }
  return out;
}
