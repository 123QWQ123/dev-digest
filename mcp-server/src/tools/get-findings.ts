import { toRunOutput } from '../domain/findings.js';
import { parseRepoArg, pickAgent, pickPr, pickRepo, pickRun } from '../domain/resolve.js';
import type { GetFindingsArgs, GetFindingsOutput } from '../domain/schemas.js';
import { reviewOfRun } from './run-agent-on-pr.js';
import type { ToolDeps } from './types.js';
import { assertRunNotFailed } from './wait-for-run.js';

/** Re-read a finished run of a PR (latest finished, or by run_id / agent). */
export async function getFindings(deps: ToolDeps, args: GetFindingsArgs): Promise<GetFindingsOutput> {
  const { api } = deps;
  const fullName = parseRepoArg(args.repo);

  const repo = pickRepo(await api.listRepos(), fullName);
  const { id: prId } = pickPr(await api.listPulls(repo.id), args.pr);
  const agentId =
    args.agent === undefined
      ? undefined
      : pickAgent(await api.listAgents(), args.agent, { requireEnabled: false }).id;

  const run = pickRun(await api.listRuns(prId), { run_id: args.run_id, agentId, pr: args.pr });
  assertRunNotFailed(run);

  const review = run.status === 'done' ? reviewOfRun(await api.listReviews(prId), run.run_id) : null;
  const out = toRunOutput(run, review, {
    repo: repo.full_name,
    pr: args.pr,
    minSeverity: args.min_severity,
    limit: args.limit,
    detail: args.detail,
  });
  return { ...out, out_of_scope_dropped: review?.out_of_scope_dropped ?? 0 };
}
