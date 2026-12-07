import type {
  Agent,
  BlastRadiusReport,
  ConventionList,
  PrMeta,
  Repo,
  ReviewRecord,
  ReviewRunResponse,
  RunSummary,
} from '../contracts/api.js';

/** The only door to DevDigest. Implemented by infra/http-api.ts (and by fakes in tests). */
export interface DevDigestApi {
  listAgents(): Promise<Agent[]>;
  listRepos(): Promise<Repo[]>;
  listPulls(repoId: string): Promise<PrMeta[]>;
  /** Re-sync PR detail (files) the way the studio does before a review. */
  refreshPull(prId: string): Promise<void>;
  /** Always a single-agent run: body is exactly {agentId}. */
  startReview(prId: string, agentId: string): Promise<ReviewRunResponse>;
  listRuns(prId: string): Promise<RunSummary[]>;
  listReviews(prId: string): Promise<ReviewRecord[]>;
  getConventions(repoId: string): Promise<ConventionList>;
  /** The studio's blast-radius map, precomputed from the repo-intel index (no model). */
  getBlastRadius(prId: string): Promise<BlastRadiusReport>;
}

/** Time is injected so polling can be tested with a fake clock. */
export interface Clock {
  now(): number;
  /** Resolves (without error) early when the signal aborts. */
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
}
