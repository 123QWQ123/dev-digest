import type { ReviewRecord } from '@devdigest/shared';
import { ToolError, badApiResponse } from '../domain/errors.js';
import { toRunOutput, type RunLike } from '../domain/findings.js';
import { parseRepoArg, pickAgent, pickPr, pickRepo } from '../domain/resolve.js';
import { WAIT, type RunAgentOnPrArgs, type RunOutput } from '../domain/schemas.js';
import type { RunContext, ToolDeps } from './types.js';
import { waitForRun } from './wait-for-run.js';

/** Pick the review produced by this run (the PR can hold reviews of many runs). */
export function reviewOfRun(reviews: readonly ReviewRecord[], runId: string): ReviewRecord | null {
  return reviews.find((r) => r.run_id === runId) ?? null;
}

/**
 * resolve → refresh PR → start review ({agentId} only) → wait → findings.
 * A timeout is not an error: it returns status "running" with a next step.
 */
export async function runAgentOnPr(
  deps: ToolDeps,
  args: RunAgentOnPrArgs,
  ctx: RunContext = {},
): Promise<RunOutput> {
  const { api, clock } = deps;
  const fullName = parseRepoArg(args.repo);

  const agent = pickAgent(await api.listAgents(), args.agent, { requireEnabled: true });
  const repo = pickRepo(await api.listRepos(), fullName);
  const { id: prId } = pickPr(await api.listPulls(repo.id), args.pr);

  await api.refreshPull(prId);
  const started = await api.startReview(prId, agent.id);
  const target = started.runs[0];
  if (!target) throw badApiResponse();

  const projection = {
    repo: repo.full_name,
    pr: args.pr,
    minSeverity: args.min_severity,
    limit: args.limit,
    detail: 'concise' as const,
  };
  const stub: RunLike = {
    run_id: target.run_id,
    agent_id: target.agent_id,
    agent_name: target.agent_name,
    status: 'running',
    duration_ms: null,
    cost_usd: null,
    score: null,
  };

  const waited = await waitForRun(api, prId, target.run_id, {
    waitMs: (args.wait_seconds ?? WAIT.defaultSeconds) * 1000,
    pollMs: WAIT.pollMs,
    clock,
    signal: ctx.signal,
    notify: ctx.notify,
  });

  if (waited.kind !== 'done') {
    return toRunOutput(waited.run ?? stub, null, projection);
  }
  let reviews: ReviewRecord[];
  try {
    reviews = await api.listReviews(prId);
  } catch (err) {
    if (err instanceof ToolError) {
      throw new ToolError(
        err.code,
        `${err.message} while reading the finished review`,
        'Call get_findings with repo, pr and this run_id',
      );
    }
    throw err;
  }
  return toRunOutput(waited.run, reviewOfRun(reviews, target.run_id), projection);
}
