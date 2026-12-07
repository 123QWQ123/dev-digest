import type { FindingRecord, ReviewRecord, RunSummary, Severity } from '../contracts/api.js';
import {
  LIMITS,
  type FindingState,
  type ReviewFinding,
  type ReviewOutput,
  type SeverityCounts,
} from './schemas.js';
import { sanitize } from './text.js';

const RANK: Record<Severity, number> = { CRITICAL: 0, WARNING: 1, SUGGESTION: 2 };

export interface ProjectionOptions {
  minSeverity: Severity;
  limit: number;
}

/** The part of a run the projection needs (a full RunSummary or a just-started run stub). */
export type RunLike = Pick<RunSummary, 'run_id' | 'agent_id' | 'agent_name' | 'status' | 'duration_ms' | 'cost_usd' | 'score'>;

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

function toFinding(f: FindingRecord): ReviewFinding {
  return {
    severity: f.severity,
    category: sanitize(f.category, 40),
    title: sanitize(f.title, LIMITS.title),
    file: sanitize(f.file, LIMITS.file),
    start_line: f.start_line,
    end_line: f.end_line,
    rationale: sanitize(f.rationale, LIMITS.rationale),
    suggestion: f.suggestion ? sanitize(f.suggestion, LIMITS.suggestion) : null,
    state: findingState(f),
  };
}

/**
 * One review as a single object (verdict, summary, score + findings), shared by
 * run_agent_on_pr and get_findings. `total_findings` and `counts` cover ALL findings
 * of the review; `findings` is filtered by min_severity, sorted and limited.
 * `review` is null while the run is still running (or when a done run has no stored review).
 */
export function toReviewOutput(run: RunLike, review: ReviewRecord | null, opts: ProjectionOptions): ReviewOutput {
  const all = review?.findings ?? [];
  const matching = all.filter((f) => RANK[f.severity] <= RANK[opts.minSeverity]).sort(compareFindings);
  const limit = Math.max(1, Math.min(opts.limit, LIMITS.maxFindings));
  const page = matching.slice(0, limit).map(toFinding);
  const agentName = review?.agent_name ?? run.agent_name;

  return {
    review_id: review?.id ?? null,
    run_id: run.run_id,
    agent_id: run.agent_id,
    agent_name: agentName ? sanitize(agentName, LIMITS.agentName) : null,
    status: run.status === 'done' ? 'done' : 'running',
    verdict: review?.verdict ?? null,
    summary: review?.summary ? sanitize(review.summary, LIMITS.summary) : null,
    score: review?.score ?? run.score,
    model: review?.model ? sanitize(review.model, LIMITS.agentName) : null,
    created_at: review?.created_at ?? null,
    total_findings: all.length,
    counts: countBySeverity(all),
    findings: page,
    truncated: page.length < matching.length,
    out_of_scope_dropped: review?.out_of_scope_dropped ?? 0,
    duration_ms: run.duration_ms,
    cost_usd: run.cost_usd,
  };
}

/** Pick the review produced by a run (the PR can hold reviews of many runs). */
export function reviewOfRun(reviews: readonly ReviewRecord[], runId: string): ReviewRecord | null {
  return reviews.find((r) => r.run_id === runId) ?? null;
}

export const STEP = {
  running: 'Call get_findings with repo, pr and this run_id in ~1 minute',
  truncated: 'Call get_findings with a higher limit or min_severity CRITICAL to narrow the list',
} as const;

/**
 * Keep the whole result under the output budget: drop findings from the end of the
 * review that has the most of them (lowest severity goes first, the list is sorted)
 * and mark that review truncated. Verdict, summary, score and counts always stay.
 */
export function fitBudget<T extends object>(out: T, reviews: ReviewOutput[], budget = LIMITS.findingsBudgetChars): void {
  let size = JSON.stringify(out).length;
  while (size >= budget) {
    let target: ReviewOutput | undefined;
    for (const r of reviews) if (r.findings.length > 0 && (!target || r.findings.length > target.findings.length)) target = r;
    if (!target) return;
    const dropped = target.findings.pop();
    size -= JSON.stringify(dropped).length + 1;
    if (!target.truncated) size += 'true'.length - 'false'.length;
    target.truncated = true;
  }
}
