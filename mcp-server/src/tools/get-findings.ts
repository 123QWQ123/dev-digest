import { STEP, fitBudget, reviewOfRun, toReviewOutput } from '../domain/findings.js';
import { parseRepoArg, pickAgent, pickPr, pickRepo, selectRuns } from '../domain/resolve.js';
import { LIMITS, type GetFindingsArgs, type GetFindingsOutput } from '../domain/schemas.js';
import type { ToolDeps } from './types.js';
import { assertRunNotFailed } from './wait-for-run.js';

/**
 * Reviews of a PR: the latest review of each agent by default, every run with all_runs,
 * or exactly one run with run_id. Each review is one object with verdict, summary and score.
 */
export async function getFindings(deps: ToolDeps, args: GetFindingsArgs): Promise<GetFindingsOutput> {
  const { api } = deps;
  const fullName = parseRepoArg(args.repo);

  const repo = pickRepo(await api.listRepos(), fullName);
  const { id: prId } = pickPr(await api.listPulls(repo.id), args.pr);
  const agentId =
    args.agent === undefined
      ? undefined
      : pickAgent(await api.listAgents(), args.agent, { requireEnabled: false }).id;

  const runs = selectRuns(await api.listRuns(prId), {
    run_id: args.run_id,
    agentId,
    pr: args.pr,
    allRuns: args.all_runs,
  });
  for (const run of runs) assertRunNotFailed(run);

  const page = runs.slice(0, LIMITS.maxReviews);
  const stored = page.some((r) => r.status === 'done') ? await api.listReviews(prId) : [];
  const opts = { minSeverity: args.min_severity, limit: args.limit };
  const reviews = page.map((run) =>
    toReviewOutput(run, run.status === 'done' ? reviewOfRun(stored, run.run_id) : null, opts),
  );

  const out: GetFindingsOutput = {
    repo: repo.full_name,
    pr: args.pr,
    reviews,
    total_findings: reviews.reduce((n, r) => n + r.total_findings, 0),
    all_runs: args.all_runs,
    truncated: page.length < runs.length,
  };
  fitBudget(out, reviews);
  if (reviews.some((r) => r.status === 'running')) out.next_step = STEP.running;
  else if (reviews.some((r) => r.truncated)) out.next_step = STEP.truncated;
  else if (out.truncated) out.next_step = 'Pass agent or run_id to read an older review';
  return out;
}
