import type {
  EvalCaseKind,
  EvalCaseLastResult,
  EvalCaseStatus,
  EvalConfigSnapshot,
  EvalMetrics,
  EvalRunDetail,
  EvalRunStatus,
  EvalRunSummary,
  Finding,
} from '@devdigest/shared';

/** The PR fields review-context assembly needs (repo-intel lookups, task line). */
export interface CasePull {
  id: string;
  repoId: string;
  base: string;
  headSha: string;
  body: string | null;
  number: number;
  title: string;
  author: string;
}

/** A stored regression case (domain shape; no ORM types leak out of the repository). */
export interface StoredCase {
  id: string;
  workspaceId: string;
  ownerId: string;
  name: string;
  kind: EvalCaseKind;
  status: EvalCaseStatus;
  sourceFindingId: string | null;
  prId: string | null;
  file: string;
  startLine: number;
  endLine: number;
  severity: string | null;
  category: string | null;
  title: string | null;
  notes: string | null;
  /** Frozen diff the case is evaluated against. */
  inputDiff: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewCase {
  ownerId: string;
  name: string;
  kind: EvalCaseKind;
  status: EvalCaseStatus;
  sourceFindingId?: string | null;
  prId?: string | null;
  file: string;
  startLine: number;
  endLine: number;
  severity?: string | null;
  category?: string | null;
  title?: string | null;
  notes?: string | null;
  inputDiff: string;
}

/** Editable columns of a case (`updateCase`). */
export interface CaseValues {
  name?: string;
  kind?: EvalCaseKind;
  status?: EvalCaseStatus;
  file?: string;
  startLine?: number;
  endLine?: number;
  notes?: string | null;
}

/** A finding with what is needed to turn it into a case. */
export interface FindingForCase {
  findingId: string;
  agentId: string | null;
  prId: string;
  title: string;
  file: string;
  startLine: number;
  endLine: number;
  severity: string;
  category: string;
  acceptedAt: Date | null;
  dismissedAt: Date | null;
}

/** A case as frozen into a run (what the run executes against). */
export interface SnapshotCaseFull {
  id: string;
  name: string;
  kind: EvalCaseKind;
  file: string;
  start_line: number;
  end_line: number;
  pr_id: string | null;
  diff: string;
}

export interface CreateRunInput {
  workspaceId: string;
  agentId: string;
  trials: number;
  agentVersion: number;
  config: EvalConfigSnapshot;
  cases: SnapshotCaseFull[];
  datasetVersion: number;
  datasetHash: string;
}

/** What the executor reads: the frozen snapshot, never the live cases or agent. */
export interface ExecutionRun {
  id: string;
  workspaceId: string;
  agentId: string | null;
  status: EvalRunStatus;
  trials: number;
  config: EvalConfigSnapshot;
  cases: SnapshotCaseFull[];
}

export interface RunResultRow {
  caseId: string;
  trial: number;
  pass: boolean;
  found: boolean | null;
  violated: boolean | null;
  actualFindings: Finding[];
  dropped: { title: string; reason: string }[];
  noRepoContext: boolean;
  error: string | null;
}

export interface CompleteRunInput {
  metrics: EvalMetrics;
  costUsd: number | null;
  results: RunResultRow[];
}

/** Thrown by `createRunning` when the agent already has a running run (partial unique index). */
export class RunInProgressError extends Error {
  constructor() {
    super('Run already in progress');
    this.name = 'RunInProgressError';
  }
}

/** Persistence port of the evals module (implemented by `EvalsRepository`). Workspace-scoped. */
export interface EvalsStore {
  // findings / PRs (read-only lookups)
  findingForCase(workspaceId: string, findingId: string): Promise<FindingForCase | undefined>;
  getPrFiles(prId: string): Promise<{ path: string; patch: string | null }[]>;
  getPull(workspaceId: string, prId: string): Promise<CasePull | undefined>;
  getRepo(workspaceId: string, repoId: string): Promise<{ owner: string; name: string } | undefined>;

  // cases
  listCases(workspaceId: string, agentId: string): Promise<StoredCase[]>;
  getCase(workspaceId: string, id: string): Promise<StoredCase | undefined>;
  createCase(workspaceId: string, input: NewCase, bumpDataset: boolean): Promise<StoredCase>;
  /** One case per source finding: an existing one is returned with `created: false` (AC-48). */
  /** `bump`: the new case changes the confirmed set (decided by the service, AC-13); applied only when inserted. */
  createFromFinding(workspaceId: string, input: NewCase, bump: boolean): Promise<{ case: StoredCase; created: boolean }>;
  updateCase(workspaceId: string, id: string, values: CaseValues, bumpDataset: boolean): Promise<StoredCase | undefined>;
  deleteCase(workspaceId: string, id: string, bumpDataset: boolean): Promise<boolean>;
  datasetVersion(workspaceId: string, agentId: string): Promise<number>;
  /** Confirmed cases + dataset version read in one tx under the agent's case-mutation lock (AC-12/13). */
  confirmedSnapshot(workspaceId: string, agentId: string): Promise<{ cases: StoredCase[]; datasetVersion: number }>;
  lastResults(workspaceId: string, agentId: string): Promise<Map<string, EvalCaseLastResult>>;
  caseCounts(workspaceId: string): Promise<Map<string, { total: number; confirmed: number }>>;

  // runs
  createRunning(workspaceId: string, input: CreateRunInput): Promise<string>;
  getExecutionRun(runId: string): Promise<ExecutionRun | undefined>;
  agentIdOfRun(runId: string): Promise<string | null>;
  completeRun(runId: string, input: CompleteRunInput): Promise<void>;
  failRun(runId: string, error: string): Promise<void>;
  failOrphanedRuns(): Promise<number>;
  listRuns(workspaceId: string, agentId: string, limit: number): Promise<EvalRunSummary[]>;
  getRunDetail(workspaceId: string, runId: string): Promise<EvalRunDetail | undefined>;
  recentRuns(workspaceId: string, limit: number): Promise<EvalRunSummary[]>;
  latestDonePerAgent(workspaceId: string): Promise<Map<string, EvalRunSummary>>;
}

/** Runs one stored eval run to its end state (never throws; failures are persisted). */
export interface EvalRunExecutorPort {
  execute(runId: string): Promise<void>;
}
