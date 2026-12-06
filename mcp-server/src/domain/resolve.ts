import type { Agent, PrMeta, Repo, RunSummary } from '@devdigest/shared';
import { NEXT_STEP, ToolError } from './errors.js';
import { sanitize } from './text.js';

const REPO_FORMAT = /^[\w.-]+\/[\w.-]+$/;
const REPO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LISTED_REPOS = 20;

/** Validate the flat `repo` argument: "owner/name", or a DevDigest repo id (uuid from the studio URL). */
export function parseRepoArg(repo: string): string {
  const value = repo.trim();
  if (!REPO_FORMAT.test(value) && !REPO_ID.test(value)) {
    throw new ToolError(
      'invalid_repo',
      `Invalid repo "${sanitize(repo, 80)}": expected "owner/name" or a DevDigest repo id`,
      'Pass repo as "owner/name" (e.g. from `gh repo view --json nameWithOwner`)',
    );
  }
  return value;
}

/** Exact repo id, or exact `full_name` (case-insensitive). Never a substring match. */
export function pickRepo(repos: readonly Repo[], fullName: string): Repo {
  const wanted = fullName.toLowerCase();
  const found = repos.find((r) => r.id.toLowerCase() === wanted || r.full_name.toLowerCase() === wanted);
  if (found) return found;
  const names = repos.slice(0, MAX_LISTED_REPOS).map((r) => sanitize(r.full_name, 100));
  const imported = names.length > 0 ? names.join(', ') : 'none';
  throw new ToolError(
    'repo_not_imported',
    `Repository "${sanitize(fullName, 100)}" is not imported in DevDigest`,
    `Add the repo in the DevDigest studio, or use an imported one: ${imported}`,
  );
}

export interface PickAgentOptions {
  /** run_agent_on_pr must refuse disabled agents; get_findings may read their runs. */
  requireEnabled: boolean;
}

/** Exact id first, then exact (case-insensitive) name. Never a substring match. */
export function pickAgent(agents: readonly Agent[], input: string, opts: PickAgentOptions): Agent {
  const key = input.trim();
  let agent = agents.find((a) => a.id === key);
  if (!agent) {
    const byName = agents.filter((a) => a.name.trim().toLowerCase() === key.toLowerCase());
    if (byName.length > 1) {
      throw new ToolError(
        'agent_ambiguous',
        `Several agents are named "${sanitize(key, 80)}"`,
        'Call list_agents and pass the agent id instead of the name',
      );
    }
    agent = byName[0];
  }
  if (!agent) {
    throw new ToolError(
      'agent_not_found',
      `No agent "${sanitize(key, 80)}" in DevDigest`,
      NEXT_STEP.listAgents,
    );
  }
  if (opts.requireEnabled && !agent.enabled) {
    throw new ToolError(
      'agent_disabled',
      `Agent "${sanitize(agent.name, 80)}" is disabled`,
      'Enable it in DevDigest studio → Agents, or call list_agents for an enabled id',
    );
  }
  return agent;
}

/** Find the PR by number; its id may be missing in list payloads, which makes it unusable. */
export function pickPr(pulls: readonly PrMeta[], number: number): { id: string; meta: PrMeta } {
  if (!Number.isInteger(number) || number <= 0) {
    throw new ToolError(
      'invalid_pr',
      `pr must be a positive PR number, got ${String(number)}`,
      'Pass the PR number as `pr`, e.g. 3 (list PRs with `gh pr list -R <repo>`)',
    );
  }
  const meta = pulls.find((p) => p.number === number);
  if (!meta || meta.id == null || meta.id === '') {
    throw new ToolError(
      'pr_not_found',
      `PR #${number} was not found in DevDigest for this repo`,
      'Check the PR number (e.g. `gh pr view <pr> -R <repo>`) and the GitHub token in DevDigest Settings',
    );
  }
  return { id: meta.id, meta };
}

export interface PickRunOptions {
  run_id?: string | undefined;
  /** PR number, only for the error message. */
  pr?: number | undefined;
  agentId?: string | undefined;
}

function newestFirst(runs: readonly RunSummary[]): RunSummary[] {
  return [...runs].sort((a, b) => (b.ran_at ?? '').localeCompare(a.ran_at ?? ''));
}

/**
 * Choose which run of a PR to report.
 * - run_id: exactly that run; it must belong to this PR.
 * - otherwise: newest `done` run (of the agent, if given); else newest `running`; else no_finished_run.
 */
export function pickRun(runs: readonly RunSummary[], opts: PickRunOptions): RunSummary {
  if (opts.run_id !== undefined) {
    const run = runs.find((r) => r.run_id === opts.run_id);
    if (!run) {
      throw new ToolError(
        'run_not_found',
        `Run ${sanitize(opts.run_id, 64)} is not a run of PR #${opts.pr ?? '?'} in this repo`,
        'Check that pr is the PR the run was started on, or call get_findings with repo and pr only (latest finished run)',
      );
    }
    return run;
  }
  const scoped = newestFirst(runs).filter((r) => opts.agentId === undefined || r.agent_id === opts.agentId);
  const done = scoped.find((r) => r.status === 'done');
  if (done) return done;
  const running = scoped.find((r) => r.status === 'running');
  if (running) return running;
  throw new ToolError(
    'no_finished_run',
    opts.agentId === undefined
      ? 'This PR has no finished DevDigest run yet'
      : 'This agent has no finished run on this PR yet',
    'Call run_agent_on_pr to review the PR first',
  );
}
