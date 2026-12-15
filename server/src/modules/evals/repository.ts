import type { Db } from '../../db/client.js';
import type { EvalCaseLastResult, EvalOwnerKind, EvalRunDetail, EvalRunSummary } from '@devdigest/shared';
import type { HostCandidate } from './domain/skill-host.js';
import type {
  CasePull,
  CaseValues,
  CompleteCheckInput,
  CompleteRunInput,
  CreateCheckInput,
  CreateRunInput,
  EvalsStore,
  ExecutionCheck,
  ExecutionRun,
  EvalOwner,
  FindingForCase,
  NewCase,
  RunOwnersState,
  SkillForEval,
  SkillWithCases,
  StoredCase,
} from './ports.js';
import * as cases from './repository/cases.repo.js';
import * as checks from './repository/checks.repo.js';
import * as runs from './repository/runs.repo.js';
import * as skills from './repository/skills.repo.js';

/**
 * Evals data access — the only layer touching the DB for this module. Owns `eval_cases`,
 * `eval_datasets`, `eval_runs`, `eval_run_results`, `eval_case_checks`; reads findings / PR / skill / agent rows for case creation and skill runs.
 * Query bodies live under `./repository/` (cases + lookups, runs). Workspace-scoped throughout.
 */
export class EvalsRepository implements EvalsStore {
  constructor(private db: Db) {}

  findingForCase(workspaceId: string, findingId: string): Promise<FindingForCase | undefined> {
    return cases.findingForCase(this.db, workspaceId, findingId);
  }
  getPrFiles(prId: string): Promise<{ path: string; patch: string | null }[]> {
    return cases.getPrFiles(this.db, prId);
  }
  getPull(workspaceId: string, prId: string): Promise<CasePull | undefined> {
    return cases.getPull(this.db, workspaceId, prId);
  }

  getRepo(workspaceId: string, repoId: string): Promise<{ owner: string; name: string } | undefined> {
    return cases.getRepo(this.db, workspaceId, repoId);
  }
  confirmedSnapshot(workspaceId: string, owner: EvalOwner): Promise<{ cases: StoredCase[]; datasetVersion: number }> {
    return cases.confirmedSnapshot(this.db, workspaceId, owner);
  }

  listCases(workspaceId: string, owner: EvalOwner): Promise<StoredCase[]> {
    return cases.listCases(this.db, workspaceId, owner);
  }
  getCase(workspaceId: string, id: string): Promise<StoredCase | undefined> {
    return cases.getCase(this.db, workspaceId, id);
  }
  createCase(workspaceId: string, input: NewCase, bumpDataset: boolean): Promise<StoredCase> {
    return cases.createCase(this.db, workspaceId, input, bumpDataset);
  }
  createFromFinding(workspaceId: string, input: NewCase, bump: boolean): Promise<{ case: StoredCase; created: boolean }> {
    return cases.createFromFinding(this.db, workspaceId, input, bump);
  }
  updateCase(workspaceId: string, id: string, values: CaseValues, bumpDataset: boolean): Promise<StoredCase | undefined> {
    return cases.updateCase(this.db, workspaceId, id, values, bumpDataset);
  }
  deleteCase(workspaceId: string, id: string, bumpDataset: boolean): Promise<boolean> {
    return cases.deleteCase(this.db, workspaceId, id, bumpDataset);
  }
  datasetVersion(workspaceId: string, owner: EvalOwner): Promise<number> {
    return cases.datasetVersion(this.db, workspaceId, owner);
  }
  lastResults(workspaceId: string, owner: EvalOwner): Promise<Map<string, EvalCaseLastResult>> {
    return cases.lastResults(this.db, workspaceId, owner);
  }
  caseCounts(workspaceId: string, kind: EvalOwnerKind): Promise<Map<string, { total: number; confirmed: number }>> {
    return cases.caseCounts(this.db, workspaceId, kind);
  }

  getSkill(workspaceId: string, skillId: string): Promise<SkillForEval | undefined> {
    return skills.getSkill(this.db, workspaceId, skillId);
  }
  reviewSkills(workspaceId: string, findingId: string): Promise<{ id: string; name: string }[]> {
    return skills.reviewSkills(this.db, workspaceId, findingId);
  }
  hostCandidates(workspaceId: string, skillId: string): Promise<HostCandidate[]> {
    return skills.hostCandidates(this.db, workspaceId, skillId);
  }
  skillsWithCases(workspaceId: string): Promise<SkillWithCases[]> {
    return skills.skillsWithCases(this.db, workspaceId);
  }

  createCheck(workspaceId: string, input: CreateCheckInput): Promise<string> {
    return checks.createCheck(this.db, workspaceId, input);
  }
  getExecutionCheck(checkId: string): Promise<ExecutionCheck | undefined> {
    return checks.getExecutionCheck(this.db, checkId);
  }
  checkAgentAlive(checkId: string): Promise<boolean> {
    return checks.checkAgentAlive(this.db, checkId);
  }
  completeCheck(checkId: string, input: CompleteCheckInput): Promise<void> {
    return checks.completeCheck(this.db, checkId, input);
  }
  failCheck(checkId: string, error: string, durationMs: number | null): Promise<void> {
    return checks.failCheck(this.db, checkId, error, durationMs);
  }
  failOrphanedChecks(): Promise<number> {
    return checks.failOrphanedChecks(this.db);
  }
  runningCheckCaseIds(workspaceId: string, caseIds: string[]): Promise<Set<string>> {
    return checks.runningCheckCaseIds(this.db, workspaceId, caseIds);
  }

  createRunning(workspaceId: string, input: CreateRunInput): Promise<string> {
    return runs.createRunning(this.db, workspaceId, input);
  }
  getExecutionRun(runId: string): Promise<ExecutionRun | undefined> {
    return runs.getExecutionRun(this.db, runId);
  }
  runOwnersAlive(runId: string): Promise<RunOwnersState> {
    return runs.runOwnersAlive(this.db, runId);
  }
  completeRun(runId: string, input: CompleteRunInput): Promise<void> {
    return runs.completeRun(this.db, runId, input);
  }
  failRun(runId: string, error: string): Promise<void> {
    return runs.failRun(this.db, runId, error);
  }
  failOrphanedRuns(): Promise<number> {
    return runs.failOrphanedRuns(this.db);
  }
  listRuns(workspaceId: string, owner: EvalOwner, limit: number): Promise<EvalRunSummary[]> {
    return runs.listRuns(this.db, workspaceId, owner, limit);
  }
  getRunDetail(workspaceId: string, runId: string): Promise<EvalRunDetail | undefined> {
    return runs.getRunDetail(this.db, workspaceId, runId);
  }
  recentRuns(workspaceId: string, limit: number): Promise<EvalRunSummary[]> {
    return runs.recentRuns(this.db, workspaceId, limit);
  }
  latestDonePerAgent(workspaceId: string): Promise<Map<string, EvalRunSummary>> {
    return runs.latestDonePerAgent(this.db, workspaceId);
  }
  latestDonePerSkill(workspaceId: string): Promise<Map<string, EvalRunSummary>> {
    return runs.latestDonePerSkill(this.db, workspaceId);
  }
}
