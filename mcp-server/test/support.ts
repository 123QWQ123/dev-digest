import type {
  Agent,
  BlastRadiusReport,
  ConventionList,
  FindingRecord,
  PrMeta,
  Repo,
  ReviewRecord,
  ReviewRunResponse,
  RunSummary,
} from '../src/contracts/api.js';
import type { Clock, DevDigestApi } from '../src/domain/ports.js';
import type { ToolDeps } from '../src/tools/types.js';

export const ids = {
  agent: '11111111-1111-4111-8111-111111111111',
  agent2: '22222222-2222-4222-8222-222222222222',
  disabledAgent: '33333333-3333-4333-8333-333333333333',
  repo: '44444444-4444-4444-8444-444444444444',
  pr: '55555555-5555-4555-8555-555555555555',
  run: '66666666-6666-4666-8666-666666666666',
  run2: '77777777-7777-4777-8777-777777777777',
  review: '88888888-8888-4888-8888-888888888888',
  foreignRun: '99999999-9999-4999-8999-999999999999',
};

export function makeAgent(over: Partial<Agent> = {}): Agent {
  return {
    id: ids.agent,
    name: 'Security Reviewer',
    description: 'Looks for security problems',
    provider: 'openrouter',
    model: 'anthropic/claude-sonnet',
    system_prompt: 'SECRET SYSTEM PROMPT',
    enabled: true,
    version: 1,
    strategy: 'single-pass',
    ci_fail_on: 'critical',
    repo_intel: true,
    ...over,
  } as Agent;
}

export function makeRepo(over: Partial<Repo> = {}): Repo {
  return {
    id: ids.repo,
    workspace_id: 'ws',
    owner: 'acme',
    name: 'api',
    full_name: 'acme/api',
    default_branch: 'main',
    clone_path: null,
    last_polled_at: null,
    created_by: null,
    ...over,
  };
}

export function makePr(over: Partial<PrMeta> = {}): PrMeta {
  return {
    id: ids.pr,
    number: 3,
    title: 'Add login',
    author: 'dev',
    branch: 'feat',
    base: 'main',
    head_sha: 'abc',
    additions: 1,
    deletions: 0,
    files_count: 1,
    status: 'open',
    ...over,
  };
}

export function makeRun(over: Partial<RunSummary> = {}): RunSummary {
  return {
    run_id: ids.run,
    agent_id: ids.agent,
    agent_name: 'Security Reviewer',
    provider: 'openrouter',
    model: 'm',
    status: 'done',
    error: null,
    duration_ms: 4200,
    tokens_in: 10,
    tokens_out: 5,
    cost_usd: 0.01,
    findings_count: 0,
    grounding: null,
    ran_at: '2026-12-06T10:00:00.000Z',
    score: 72,
    blockers: 1,
    ...over,
  };
}

let findingSeq = 0;
export function makeFinding(over: Partial<FindingRecord> = {}): FindingRecord {
  findingSeq += 1;
  return {
    id: `f-${findingSeq}`,
    severity: 'WARNING',
    category: 'bug',
    title: `Finding ${findingSeq}`,
    file: 'src/a.ts',
    start_line: 10,
    end_line: 12,
    rationale: 'Because.',
    suggestion: 'Fix it.',
    confidence: 0.8,
    scope: 'in',
    review_id: ids.review,
    accepted_at: null,
    dismissed_at: null,
    ...over,
  } as FindingRecord;
}

export function makeReview(over: Partial<ReviewRecord> = {}): ReviewRecord {
  return {
    id: ids.review,
    pr_id: ids.pr,
    agent_id: ids.agent,
    run_id: ids.run,
    agent_name: 'Security Reviewer',
    kind: 'review',
    verdict: 'request_changes',
    summary: 'Needs work.',
    score: 72,
    model: 'm',
    out_of_scope_dropped: 0,
    created_at: '2026-12-06T10:00:00.000Z',
    findings: [],
    ...over,
  };
}

/** A full-index blast report: one changed symbol with `callerCount` callers, one endpoint, one cron. */
export function makeBlast(callerCount = 12, over: Partial<BlastRadiusReport> = {}): BlastRadiusReport {
  return {
    changed_symbols: [{ name: 'getContext', file: 'src/ctx.ts', kind: 'function' }],
    downstream: [
      {
        symbol: 'getContext',
        file: 'src/ctx.ts',
        callers: Array.from({ length: callerCount }, (_, i) => ({ name: `route${i}`, file: `src/routes/r${i}.ts`, line: 10 + i })),
        endpoints_affected: ['GET /agents', 'GET /pulls/:id'],
        crons_affected: ['job:nightly'],
        truncated: false,
      },
    ],
    summary: `1 changed symbol, ${callerCount} callers, 2 endpoints, 1 cron`,
    degraded: false,
    reason: null,
    indexed_sha: 'idx1234',
    stats: { symbols: 1, callers: callerCount, endpoints: 2, crons: 1, files: 1 },
    limits: { max_callers_per_symbol: 20, depth: 1 },
    ...over,
  };
}

/** Fake clock: sleep advances virtual time instantly (and resolves early on abort). */
export class FakeClock implements Clock {
  t = 1_000_000;
  sleeps: number[] = [];
  onSleep: (() => void) | undefined;
  now(): number {
    return this.t;
  }
  async sleep(ms: number, signal?: AbortSignal): Promise<void> {
    this.sleeps.push(ms);
    if (signal?.aborted) return;
    this.t += ms;
    this.onSleep?.();
  }
}

type Calls = Record<keyof DevDigestApi, unknown[][]>;

/** Scriptable fake of the DevDigest API port; records every call. */
export class FakeApi implements DevDigestApi {
  agents: Agent[] = [makeAgent(), makeAgent({ id: ids.disabledAgent, name: 'Old One', enabled: false })];
  repos: Repo[] = [makeRepo()];
  pulls: PrMeta[] = [makePr()];
  runs: RunSummary[] = [makeRun()];
  reviews: ReviewRecord[] = [makeReview()];
  conventions: ConventionList = { items: [], last_scan_at: null };
  blast: BlastRadiusReport = makeBlast();
  startRunId: string = ids.run;
  /** Called on every listRuns: lets tests flip the run status over time. */
  onListRuns: ((n: number) => void) | undefined;
  failListRuns: (() => Error | undefined) | undefined;
  runsCalls = 0;
  calls: Calls = {
    listAgents: [],
    listRepos: [],
    listPulls: [],
    refreshPull: [],
    startReview: [],
    listRuns: [],
    listReviews: [],
    getConventions: [],
    getBlastRadius: [],
  };

  async listAgents(): Promise<Agent[]> {
    this.calls.listAgents.push([]);
    return this.agents;
  }
  async listRepos(): Promise<Repo[]> {
    this.calls.listRepos.push([]);
    return this.repos;
  }
  async listPulls(repoId: string): Promise<PrMeta[]> {
    this.calls.listPulls.push([repoId]);
    return this.pulls;
  }
  async refreshPull(prId: string): Promise<void> {
    this.calls.refreshPull.push([prId]);
  }
  async startReview(prId: string, agentId: string): Promise<ReviewRunResponse> {
    this.calls.startReview.push([prId, agentId]);
    return {
      pr_id: prId,
      runs: [{ run_id: this.startRunId, agent_id: agentId, agent_name: 'Security Reviewer' }],
      reviews: [],
    };
  }
  async listRuns(prId: string): Promise<RunSummary[]> {
    this.calls.listRuns.push([prId]);
    this.runsCalls += 1;
    const err = this.failListRuns?.();
    if (err) throw err;
    this.onListRuns?.(this.runsCalls);
    return this.runs;
  }
  async listReviews(prId: string): Promise<ReviewRecord[]> {
    this.calls.listReviews.push([prId]);
    return this.reviews;
  }
  async getConventions(repoId: string): Promise<ConventionList> {
    this.calls.getConventions.push([repoId]);
    return this.conventions;
  }
  async getBlastRadius(prId: string): Promise<BlastRadiusReport> {
    this.calls.getBlastRadius.push([prId]);
    return this.blast;
  }
}

export function makeDeps(api = new FakeApi(), clock = new FakeClock()): { deps: ToolDeps; api: FakeApi; clock: FakeClock } {
  return { deps: { api, clock }, api, clock };
}
