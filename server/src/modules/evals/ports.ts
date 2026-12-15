import type {
  EvalCaseKind,
  EvalOwnerKind,
  EvalCaseLastResult,
  EvalCaseStatus,
  EvalConfigSnapshot,
  EvalMetrics,
  EvalRunDetail,
  EvalRunStatus,
  EvalRunSummary,
  Finding,
} from '@devdigest/shared';
import type { CheckOutcome } from './domain/case-check.js';
import type { HostCandidate } from './domain/skill-host.js';

/** Whose dataset / cases / runs an operation is about: an agent or a skill (SPEC-07). */
export interface EvalOwner {
  kind: EvalOwnerKind;
  id: string;
}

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
  ownerKind: EvalOwnerKind;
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
  ownerKind: EvalOwnerKind;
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

/** A skill run's owner columns (S7/AC-9): the skill version and the host agent, frozen at start. */
export interface SkillRunOwner {
  skillId: string;
  skillVersion: number;
  hostAgentId: string;
  hostAgentName: string;
  hostAgentVersion: number;
}

export interface CreateRunInput {
  workspaceId: string;
  ownerKind: EvalOwnerKind;
  /** The agent of an agent run; null for a skill run (the host is in `skill`). */
  agentId: string | null;
  skill?: SkillRunOwner;
  trials: number;
  agentVersion: number | null;
  config: EvalConfigSnapshot;
  cases: SnapshotCaseFull[];
  datasetVersion: number;
  datasetHash: string;
}

/** What the executor reads: the frozen snapshot, never the live cases or agent. */
export interface ExecutionRun {
  id: string;
  workspaceId: string;
  ownerKind: EvalOwnerKind;
  agentId: string | null;
  /** Skill runs: the skill under test / its host (null once deleted). */
  skillId: string | null;
  hostAgentId: string | null;
  status: EvalRunStatus;
  trials: number;
  config: EvalConfigSnapshot;
  cases: SnapshotCaseFull[];
}

/** Which owner of a running run is gone (fixed reasons live in `constants.ts`). */
export type RunOwnersState = { ok: true } | { ok: false; reason: 'agent' | 'skill' | 'host' };

/** A skill as the evals module reads it (the body is what a run injects). */
export interface SkillForEval {
  id: string;
  name: string;
  body: string;
  version: number;
  enabled: boolean;
}

/** A skill with cases, for the Eval Dashboard. */
export interface SkillWithCases {
  id: string;
  name: string;
  total: number;
  confirmed: number;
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

export interface CreateCheckInput {
  caseId: string;
  agentId: string;
  config: EvalConfigSnapshot;
  case: SnapshotCaseFull;
}

/** What the executor reads for a single-case check: the frozen config and case, never the live ones. */
export interface ExecutionCheck {
  id: string;
  workspaceId: string;
  caseId: string;
  agentId: string | null;
  status: EvalRunStatus;
  config: EvalConfigSnapshot;
  case: SnapshotCaseFull;
}

export interface CompleteCheckInput extends CheckOutcome {
  actualFindings: Finding[];
  dropped: { title: string; reason: string }[];
}

/** Thrown by `createCheck` when the case already has a running check (partial unique index). */
export class CaseCheckInProgressError extends Error {
  constructor() {
    super('Case run already in progress');
    this.name = 'CaseCheckInProgressError';
  }
}

/** Thrown by `createRunning` when the agent / skill already has a running run (partial unique index). */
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
  listCases(workspaceId: string, owner: EvalOwner): Promise<StoredCase[]>;
  getCase(workspaceId: string, id: string): Promise<StoredCase | undefined>;
  createCase(workspaceId: string, input: NewCase, bumpDataset: boolean): Promise<StoredCase>;
  /** One case per source finding: an existing one is returned with `created: false` (AC-48). */
  /** `bump`: the new case changes the confirmed set (decided by the service, AC-13); applied only when inserted. */
  createFromFinding(workspaceId: string, input: NewCase, bump: boolean): Promise<{ case: StoredCase; created: boolean }>;
  updateCase(workspaceId: string, id: string, values: CaseValues, bumpDataset: boolean): Promise<StoredCase | undefined>;
  deleteCase(workspaceId: string, id: string, bumpDataset: boolean): Promise<boolean>;
  datasetVersion(workspaceId: string, owner: EvalOwner): Promise<number>;
  /** Confirmed cases + dataset version read in one tx under the owner's case-mutation lock (AC-12/13). */
  confirmedSnapshot(workspaceId: string, owner: EvalOwner): Promise<{ cases: StoredCase[]; datasetVersion: number }>;
  lastResults(workspaceId: string, owner: EvalOwner): Promise<Map<string, EvalCaseLastResult>>;
  /** Case counts per owner id for one owner kind. */
  caseCounts(workspaceId: string, kind: EvalOwnerKind): Promise<Map<string, { total: number; confirmed: number }>>;

  // skills (read-only lookups for SPEC-07)
  getSkill(workspaceId: string, skillId: string): Promise<SkillForEval | undefined>;
  /** Skills that were in the prompt of the review that produced the finding (`run_skills`), name order. */
  reviewSkills(workspaceId: string, findingId: string): Promise<{ id: string; name: string }[]>;
  /** Every agent of the workspace as a possible host for the skill. */
  hostCandidates(workspaceId: string, skillId: string): Promise<HostCandidate[]>;
  skillsWithCases(workspaceId: string): Promise<SkillWithCases[]>;

  // single-case checks (SPEC-06 section G) — never touch eval_runs / eval_datasets (D9)
  createCheck(workspaceId: string, input: CreateCheckInput): Promise<string>;
  getExecutionCheck(checkId: string): Promise<ExecutionCheck | undefined>;
  /** False once the check's agent was deleted (its `agent_id` is set null by the FK). */
  checkAgentAlive(checkId: string): Promise<boolean>;
  /** Terminal write; keeps only the newest finished check of the case; a no-op if the case was deleted. */
  completeCheck(checkId: string, input: CompleteCheckInput): Promise<void>;
  failCheck(checkId: string, error: string, durationMs: number | null): Promise<void>;
  failOrphanedChecks(): Promise<number>;
  /** Which of these cases have a running check (workspace-scoped). */
  runningCheckCaseIds(workspaceId: string, caseIds: string[]): Promise<Set<string>>;

  // runs
  createRunning(workspaceId: string, input: CreateRunInput): Promise<string>;
  getExecutionRun(runId: string): Promise<ExecutionRun | undefined>;
  /** Which owner (agent / skill / host agent) of the run no longer exists. */
  runOwnersAlive(runId: string): Promise<RunOwnersState>;
  completeRun(runId: string, input: CompleteRunInput): Promise<void>;
  failRun(runId: string, error: string): Promise<void>;
  failOrphanedRuns(): Promise<number>;
  listRuns(workspaceId: string, owner: EvalOwner, limit: number): Promise<EvalRunSummary[]>;
  getRunDetail(workspaceId: string, runId: string): Promise<EvalRunDetail | undefined>;
  recentRuns(workspaceId: string, limit: number): Promise<EvalRunSummary[]>;
  latestDonePerAgent(workspaceId: string): Promise<Map<string, EvalRunSummary>>;
  latestDonePerSkill(workspaceId: string): Promise<Map<string, EvalRunSummary>>;
}

/** Runs one stored eval run to its end state (never throws; failures are persisted). */
export interface EvalRunExecutorPort {
  execute(runId: string): Promise<void>;
  /** Runs one stored single-case check to its end state (never throws; failures are persisted). */
  executeCheck(checkId: string): Promise<void>;
}
