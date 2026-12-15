import type {
  GitClient,
  EvalAgentDashboard,
  EvalCaseRecord,
  EvalCasePreview,
  EvalCompare,
  EvalConfigSnapshot,
  EvalMetrics,
  EvalOverview,
  EvalPromoteResponse,
  EvalRunAllResponse,
  EvalRunDetail,
  EvalRunSummary,
  EvalSkillDashboard,
} from '@devdigest/shared';
import type {
  EvalCaseCheckStart,
  EvalCaseCreate,
  EvalCaseFromFinding,
  EvalCasePatch,
  EvalRunStart,
  EvalSkillRunStart,
} from '@devdigest/shared';
import { parseUnifiedDiff } from '@devdigest/reviewer-core';
import type { Container } from '../../platform/container.js';
import { ConflictError, NotFoundError } from '../../platform/errors.js';
import type { AgentRow } from '../../db/rows.js';
import { diffFromPrFiles, loadDiff } from '../_shared/diff-loader.js';
import { changesConfirmedSet } from './domain/dataset.js';
import { datasetWarning, deltas, diffExcerpt, isSameConfig, metricDrops } from './domain/metrics.js';
import { defaultHostId, hostOptions, skillRunConfig } from './domain/skill-host.js';
import { validateCaseEditorInput } from './domain/validation.js';
import {
  EVAL_OVERVIEW_RECENT_RUNS,
  EVAL_RUN_LIST_LIMIT,
  MSG_ALREADY_CURRENT,
  MSG_BAD_OWNER_CHOICE,
  MSG_CASE_RUN_IN_PROGRESS,
  MSG_DIFF_UNAVAILABLE,
  MSG_HOST_NOT_FOUND,
  MSG_NOT_DECIDED,
  MSG_RUN_IN_PROGRESS,
} from './constants.js';
import { EvalInputError } from './errors.js';
import { caseState, datasetHash, findingLabels, toRecord, toSnapshotCase } from './helpers.js';
import {
  CaseCheckInProgressError,
  RunInProgressError,
  type EvalRunExecutorPort,
  type EvalsStore,
  type EvalOwner,
  type FindingForCase,
  type SkillForEval,
  type StoredCase,
} from './ports.js';

/** The agents-repository members this service uses (explicit deps, not a service locator). */
export type EvalsAgents = Pick<
  Container['agentsRepo'],
  'getById' | 'list' | 'listEnabled' | 'effectiveSkills' | 'promoteConfig'
>;

export interface EvalsServiceDeps {
  agents: EvalsAgents;
  executor: EvalRunExecutorPort;
  /** Same diff source real reviews use (`git diff base...head`, falling back to stored pr_files). */
  git: Pick<GitClient, 'diff'>;
  log: { error: (obj: object, msg: string) => void };
}

interface ResolvedFinding {
  finding: FindingForCase & { agentId: string };
  /** Who may own the case: the agent, then the skills of the review (S7/AC-6). */
  ownerOptions: EvalCasePreview['owner_options'];
  diff: string;
  preview: EvalCasePreview;
}

const MSG_NO_CASES = 'No confirmed eval cases to run';

/**
 * The owner a case from a finding is saved for (S7/AC-6): the agent by default, or a skill that
 * was in the review's prompt. Anything else is a 400 — never an arbitrary skill id.
 */
function chooseOwner(options: ResolvedFinding['ownerOptions'], choice: EvalCaseFromFinding): EvalOwner {
  const wanted =
    choice.owner_kind === 'agent' ? options[0] : options.find((o) => o.kind === 'skill' && o.id === choice.owner_id);
  // `options[0]` is always the agent; an explicit agent id must be that agent.
  if (!wanted || (choice.owner_kind === 'agent' && choice.owner_id !== undefined && choice.owner_id !== wanted.id)) {
    throw new EvalInputError(MSG_BAD_OWNER_CHOICE);
  }
  return { kind: wanted.kind, id: wanted.id };
}

type WithMetrics<T extends EvalRunSummary> = T & { metrics: EvalMetrics };

/** A done run with its metrics (the dashboard trend and deltas need both). */
function hasMetrics<T extends EvalRunSummary>(r: T): r is WithMetrics<T> {
  return r.status === 'done' && r.metrics !== null;
}

/** A run Compare can use: done, with metrics and the frozen config. */
function isFinished(r: EvalRunDetail): r is WithMetrics<EvalRunDetail> & { config: EvalConfigSnapshot } {
  return hasMetrics(r) && r.config !== null;
}

/**
 * Evals use cases: regression cases from findings / the Case Editor, background runs of an
 * agent on its confirmed cases, dashboards, Compare and Promote. Pure rules live in `domain/`;
 * every failure the client sees is a fixed-message `AppError`.
 */
export class EvalsService {
  constructor(
    private deps: EvalsServiceDeps,
    private store: EvalsStore,
  ) {}

  // ---- cases from findings -------------------------------------------------

  /** The case-to-be for a decided finding; nothing is written (AC-4). */
  async preview(workspaceId: string, findingId: string): Promise<EvalCasePreview> {
    return (await this.resolveFinding(workspaceId, findingId)).preview;
  }

  /** Save the case; a second call for the same finding returns the existing one (AC-48). */
  async createFromFinding(
    workspaceId: string,
    findingId: string,
    choice: EvalCaseFromFinding = { owner_kind: 'agent' },
  ): Promise<{ record: EvalCaseRecord; created: boolean }> {
    const { finding, diff, preview, ownerOptions } = await this.resolveFinding(workspaceId, findingId);
    const owner = chooseOwner(ownerOptions, choice);
    // AC-13: only a confirmed case enters the dataset, so only then does the version move.
    const bump = changesConfirmedSet(null, {
      name: preview.name,
      kind: preview.kind,
      status: preview.status,
      file: preview.file,
      start_line: preview.start_line,
      end_line: preview.end_line,
      notes: null,
    });
    const { case: stored, created } = await this.store.createFromFinding(workspaceId, {
      ownerKind: owner.kind,
      ownerId: owner.id,
      name: preview.name,
      kind: preview.kind,
      status: preview.status,
      sourceFindingId: finding.findingId,
      prId: finding.prId,
      file: preview.file,
      startLine: preview.start_line,
      endLine: preview.end_line,
      severity: preview.severity,
      category: preview.category,
      title: finding.title,
      inputDiff: diff,
    }, bump);
    // An existing case (AC-48) may have a check running or a result; a new one cannot.
    return { record: created ? toRecord(stored, null, false) : await this.recordOf(workspaceId, stored), created };
  }

  private async resolveFinding(workspaceId: string, findingId: string): Promise<ResolvedFinding> {
    const f = await this.store.findingForCase(workspaceId, findingId);
    if (!f) throw new NotFoundError('Finding not found');
    const accepted = f.acceptedAt !== null;
    if (!accepted && f.dismissedAt === null) throw new ConflictError(MSG_NOT_DECIDED);
    const agent = f.agentId ? await this.deps.agents.getById(workspaceId, f.agentId) : undefined;
    if (!f.agentId || !agent) {
      throw new ConflictError('The agent that produced this finding no longer exists');
    }
    const pull = await this.store.getPull(workspaceId, f.prId);
    const repo = pull ? await this.store.getRepo(workspaceId, pull.repoId) : undefined;
    const parsed = pull && repo ? await loadDiff(this.deps, this.store, pull, repo) : await diffFromPrFiles(this.store, f.prId);
    // The case is only usable when its diff contains the finding's file (a truncated diff would never be able to match).
    const bare = (p: string) => p.replace(/^[ab]\//, '');
    if (!parsed.files.some((file) => bare(file.path) === bare(f.file))) throw new ConflictError(MSG_DIFF_UNAVAILABLE);
    const skills = await this.store.reviewSkills(workspaceId, findingId);
    const ownerOptions: ResolvedFinding['ownerOptions'] = [
      { kind: 'agent', id: f.agentId, name: agent.name },
      ...skills.map((s) => ({ kind: 'skill' as const, id: s.id, name: s.name })),
    ];
    return {
      finding: { ...f, agentId: f.agentId },
      ownerOptions,
      diff: parsed.raw,
      preview: {
        name: f.title,
        // Accepted = "the agent must keep finding this"; dismissed = "must not flag this" (draft until confirmed).
        kind: accepted ? 'must_find' : 'must_not_flag',
        status: accepted ? 'confirmed' : 'draft',
        file: f.file,
        start_line: f.startLine,
        end_line: f.endLine,
        ...findingLabels(f.severity, f.category),
        diff_excerpt: diffExcerpt(parsed.raw, f.file, f.startLine, f.endLine),
        owner_options: ownerOptions,
      },
    };
  }

  // ---- case CRUD -----------------------------------------------------------

  async listCases(workspaceId: string, agentId: string): Promise<EvalCaseRecord[]> {
    await this.requireAgent(workspaceId, agentId);
    return this.recordsOf(workspaceId, { kind: 'agent', id: agentId });
  }

  /** The skill's cases with their last results (S7/AC-1). */
  async listSkillCases(workspaceId: string, skillId: string): Promise<EvalCaseRecord[]> {
    await this.requireSkill(workspaceId, skillId);
    return this.recordsOf(workspaceId, { kind: 'skill', id: skillId });
  }

  private async recordsOf(workspaceId: string, owner: EvalOwner): Promise<EvalCaseRecord[]> {
    const [cases, last] = await Promise.all([
      this.store.listCases(workspaceId, owner),
      this.store.lastResults(workspaceId, owner),
    ]);
    const running = await this.store.runningCheckCaseIds(
      workspaceId,
      cases.map((c) => c.id),
    );
    return cases.map((c) => toRecord(c, last.get(c.id) ?? null, running.has(c.id)));
  }

  /** One case with its last result and whether a single-case run is in progress (S6/AC-50, AC-60). */
  async getCaseRecord(workspaceId: string, id: string): Promise<EvalCaseRecord> {
    return this.recordOf(workspaceId, await this.requireCase(workspaceId, id));
  }

  /**
   * Single-case run (SPEC-06 section G): one review of the case's frozen diff with the owner agent's
   * CURRENT config, stored only as the case's last result — never a run, never the dataset (D9).
   * A draft can be run (S6/AC-57); a full run of the agent does not block it (S6/AC-56).
   */
  async startCaseCheck(workspaceId: string, caseId: string, body: EvalCaseCheckStart): Promise<{ id: string }> {
    const c = await this.requireCase(workspaceId, caseId);
    // An agent case runs with its owner's current config; a skill case with a host + only that skill (S7/AC-17).
    const { agent, config } =
      c.ownerKind === 'skill'
        ? await this.skillCaseConfig(workspaceId, c.ownerId, body.host_agent_id)
        : await this.agentCaseConfig(workspaceId, c.ownerId);
    let id: string;
    try {
      id = await this.store.createCheck(workspaceId, {
        caseId: c.id,
        agentId: agent.id,
        config,
        case: toSnapshotCase(c),
      });
    } catch (err) {
      if (err instanceof CaseCheckInProgressError) throw new ConflictError(MSG_CASE_RUN_IN_PROGRESS);
      throw err;
    }
    // Fire-and-forget (the executor persists every outcome); the rejection handler keeps the API alive.
    void this.deps.executor.executeCheck(id).catch((err: unknown) => {
      this.deps.log.error({ checkId: id, err: err instanceof Error ? err.message : String(err) }, 'eval case check executor failed');
    });
    return { id };
  }

  private async agentCaseConfig(workspaceId: string, agentId: string) {
    const agent = await this.requireAgent(workspaceId, agentId);
    return { agent, config: await this.currentConfig(agent) };
  }

  /** Host = the body's agent (unknown → 400 "Host agent not found", as a skill run, S7/AC-10), else the S7/AC-19 default; none → 404 "Agent not found". */
  private async skillCaseConfig(workspaceId: string, skillId: string, hostId: string | undefined) {
    const skill = await this.requireSkill(workspaceId, skillId);
    const host = await this.skillCaseHost(workspaceId, skill.id, hostId);
    return { agent: host, config: skillRunConfig(host, skill) };
  }

  private async skillCaseHost(workspaceId: string, skillId: string, hostId: string | undefined): Promise<AgentRow> {
    if (hostId !== undefined) {
      const host = await this.deps.agents.getById(workspaceId, hostId);
      if (!host) throw new EvalInputError(MSG_HOST_NOT_FOUND);
      return host;
    }
    const id = defaultHostId(await this.store.hostCandidates(workspaceId, skillId));
    if (!id) throw new NotFoundError('Agent not found');
    return this.requireAgent(workspaceId, id);
  }

  private async recordOf(workspaceId: string, c: StoredCase): Promise<EvalCaseRecord> {
    const [last, running] = await Promise.all([
      this.store.lastResults(workspaceId, { kind: c.ownerKind, id: c.ownerId }),
      this.store.runningCheckCaseIds(workspaceId, [c.id]),
    ]);
    return toRecord(c, last.get(c.id) ?? null, running.has(c.id));
  }

  /** Case Editor: a hand-written case, saved as confirmed (AC-8); invalid input → 400 per field (AC-9). */
  async createFromEditor(workspaceId: string, agentId: string, input: EvalCaseCreate): Promise<EvalCaseRecord> {
    await this.requireAgent(workspaceId, agentId);
    return this.createEditorCase(workspaceId, { kind: 'agent', id: agentId }, input);
  }

  /** Case Editor on the skill's Evals tab: same input rules, owned by the skill (S7/AC-3). */
  async createSkillCaseFromEditor(workspaceId: string, skillId: string, input: EvalCaseCreate): Promise<EvalCaseRecord> {
    await this.requireSkill(workspaceId, skillId);
    return this.createEditorCase(workspaceId, { kind: 'skill', id: skillId }, input);
  }

  private async createEditorCase(workspaceId: string, owner: EvalOwner, input: EvalCaseCreate): Promise<EvalCaseRecord> {
    const errors = validateCaseEditorInput(
      { name: input.name, file: input.file, start_line: input.start_line, end_line: input.end_line },
      parseUnifiedDiff(input.diff),
    );
    if (Object.keys(errors).length > 0) throw new EvalInputError('Invalid eval case', errors);
    const stored = await this.store.createCase(
      workspaceId,
      {
        ownerKind: owner.kind,
        ownerId: owner.id,
        name: input.name,
        kind: input.kind,
        status: 'confirmed',
        file: input.file,
        startLine: input.start_line,
        endLine: input.end_line,
        notes: input.notes ?? null,
        inputDiff: input.diff,
      },
      true,
    );
    return toRecord(stored, null, false);
  }

  /** Edit fields and/or confirm a draft. Bumps the dataset version only when the confirmed set changes (AC-13). */
  async patchCase(workspaceId: string, id: string, p: EvalCasePatch): Promise<EvalCaseRecord> {
    const before = await this.requireCase(workspaceId, id);
    const after: StoredCase = {
      ...before,
      name: p.name ?? before.name,
      kind: p.kind ?? before.kind,
      status: p.status ?? before.status,
      file: p.file ?? before.file,
      startLine: p.start_line ?? before.startLine,
      endLine: p.end_line ?? before.endLine,
      notes: p.notes !== undefined ? p.notes : before.notes,
    };
    const errors = validateCaseEditorInput(
      { name: after.name, file: after.file, start_line: after.startLine, end_line: after.endLine },
      parseUnifiedDiff(before.inputDiff),
    );
    delete errors.diff; // the stored diff was valid when saved; only the edited fields are checked
    if (Object.keys(errors).length > 0) throw new EvalInputError('Invalid eval case', errors);
    const stored = await this.store.updateCase(
      workspaceId,
      id,
      {
        name: after.name,
        kind: after.kind,
        status: after.status,
        file: after.file,
        startLine: after.startLine,
        endLine: after.endLine,
        notes: after.notes,
      },
      changesConfirmedSet(caseState(before), caseState(after)),
    );
    if (!stored) throw new NotFoundError('Eval case not found');
    return this.recordOf(workspaceId, stored);
  }

  async deleteCase(workspaceId: string, id: string): Promise<void> {
    const before = await this.requireCase(workspaceId, id);
    const ok = await this.store.deleteCase(workspaceId, id, changesConfirmedSet(caseState(before), null));
    if (!ok) throw new NotFoundError('Eval case not found');
  }

  // ---- runs ----------------------------------------------------------------

  /**
   * Freeze the confirmed cases + the agent's config into a `running` run and hand it to the
   * background executor (AC-10/11/12/19). Returns the run id at once.
   */
  async startRun(workspaceId: string, agentId: string, start: EvalRunStart): Promise<{ id: string }> {
    const agent = await this.requireAgent(workspaceId, agentId);
    // One tx under the case-mutation lock: the cases and the dataset version belong together.
    const { cases: confirmed, datasetVersion } = await this.store.confirmedSnapshot(workspaceId, {
      kind: 'agent',
      id: agentId,
    });
    if (confirmed.length === 0) throw new EvalInputError(MSG_NO_CASES);

    const cases = confirmed.map(toSnapshotCase);
    const config = await this.currentConfig(agent);
    let id: string;
    try {
      id = await this.store.createRunning(workspaceId, {
        workspaceId,
        ownerKind: 'agent',
        agentId,
        trials: start.trials,
        agentVersion: agent.version,
        config,
        cases,
        datasetVersion,
        datasetHash: datasetHash(cases),
      });
    } catch (err) {
      if (err instanceof RunInProgressError) throw new ConflictError(MSG_RUN_IN_PROGRESS);
      throw err;
    }
    this.launch(id);
    return { id };
  }

  /**
   * Fire-and-forget (the executor persists every outcome); NOT the JobRunner — its 120 s timeout is
   * too short. The rejection handler keeps the API alive.
   */
  private launch(runId: string): void {
    void this.deps.executor.execute(runId).catch((err: unknown) => {
      this.deps.log.error({ runId, err: err instanceof Error ? err.message : String(err) }, 'eval run executor failed');
    });
  }

  /**
   * Skill run (SPEC-07): the skill's confirmed cases + the host agent's config with ONLY this skill,
   * frozen with the skill version and the host's id / name / version (S7/AC-7, AC-9). Accepted for a
   * globally disabled skill (AC-20); one running run per skill (AC-11).
   */
  async startSkillRun(workspaceId: string, skillId: string, start: EvalSkillRunStart): Promise<{ id: string }> {
    const skill = await this.requireSkill(workspaceId, skillId);
    const host = await this.deps.agents.getById(workspaceId, start.host_agent_id);
    if (!host) throw new EvalInputError(MSG_HOST_NOT_FOUND);
    const { cases: confirmed, datasetVersion } = await this.store.confirmedSnapshot(workspaceId, {
      kind: 'skill',
      id: skill.id,
    });
    if (confirmed.length === 0) throw new EvalInputError(MSG_NO_CASES);

    const cases = confirmed.map(toSnapshotCase);
    let id: string;
    try {
      id = await this.store.createRunning(workspaceId, {
        workspaceId,
        ownerKind: 'skill',
        agentId: null,
        skill: {
          skillId: skill.id,
          skillVersion: skill.version,
          hostAgentId: host.id,
          hostAgentName: host.name,
          hostAgentVersion: host.version,
        },
        trials: start.trials,
        agentVersion: null,
        config: skillRunConfig(host, skill),
        cases,
        datasetVersion,
        datasetHash: datasetHash(cases),
      });
    } catch (err) {
      if (err instanceof RunInProgressError) throw new ConflictError(MSG_RUN_IN_PROGRESS);
      throw err;
    }
    this.launch(id);
    return { id };
  }

  /** One run per enabled agent with ≥ 1 confirmed case; the rest are named with a reason (AC-18). */
  async runAll(workspaceId: string): Promise<EvalRunAllResponse> {
    const [agents, counts] = await Promise.all([
      this.deps.agents.listEnabled(workspaceId),
      this.store.caseCounts(workspaceId, 'agent'),
    ]);
    const out: EvalRunAllResponse = { started: [], skipped: [] };
    for (const a of agents) {
      const base = { agent_id: a.id, agent_name: a.name };
      if ((counts.get(a.id)?.confirmed ?? 0) === 0) {
        out.skipped.push({ ...base, reason: MSG_NO_CASES });
        continue;
      }
      try {
        const { id } = await this.startRun(workspaceId, a.id, { trials: 1 });
        out.started.push({ ...base, run_id: id });
      } catch (err) {
        if (err instanceof EvalInputError) out.skipped.push({ ...base, reason: err.message });
        else if (err instanceof ConflictError) out.skipped.push({ ...base, reason: MSG_RUN_IN_PROGRESS });
        else throw err;
      }
    }
    return out;
  }

  async listRuns(workspaceId: string, agentId: string): Promise<EvalRunSummary[]> {
    await this.requireAgent(workspaceId, agentId);
    return this.store.listRuns(workspaceId, { kind: 'agent', id: agentId }, EVAL_RUN_LIST_LIMIT);
  }

  async getRun(workspaceId: string, runId: string): Promise<EvalRunDetail> {
    const run = await this.store.getRunDetail(workspaceId, runId);
    if (!run) throw new NotFoundError('Eval run not found');
    return run;
  }

  /** Boot sweep (see `app.ts`): runs a dead process left `running` become `failed`. */
  failOrphanedRuns(): Promise<number> {
    return this.store.failOrphanedRuns();
  }

  /** Boot sweep for single-case runs a dead process left `running`. */
  failOrphanedChecks(): Promise<number> {
    return this.store.failOrphanedChecks();
  }

  // ---- compare / promote ---------------------------------------------------

  /** `b` in the payload is always the newer run, so deltas read "newer − older" and Promote targets `b`. */
  async compare(workspaceId: string, idA: string, idB: string): Promise<EvalCompare> {
    const [x, y] = await Promise.all([this.getRun(workspaceId, idA), this.getRun(workspaceId, idB)]);
    if (!x.agent_id || x.agent_id !== y.agent_id) throw new EvalInputError('Runs belong to different agents');
    if (!isFinished(x) || !isFinished(y)) throw new EvalInputError('Only finished runs can be compared');
    const [a, b] = x.started_at <= y.started_at ? [x, y] : [y, x];
    const { promotable, hint } = await this.promotability(workspaceId, b);
    return {
      a,
      b,
      deltas: deltas(b.metrics, a.metrics),
      prompt_a: a.config.system_prompt,
      prompt_b: b.config.system_prompt,
      dataset_warning: datasetWarning([{ dataset_version: a.dataset_version }, { dataset_version: b.dataset_version }]),
      promotable,
      promote_hint: hint,
    };
  }

  /** Save the run's frozen config as a new version of its agent (AC-38). */
  async promote(workspaceId: string, runId: string): Promise<EvalPromoteResponse> {
    const run = await this.getRun(workspaceId, runId);
    const { promotable, hint } = await this.promotability(workspaceId, run);
    if (!promotable || !run.agent_id || !run.config) throw new ConflictError(hint ?? MSG_ALREADY_CURRENT);
    const saved = await this.deps.agents.promoteConfig(workspaceId, run.agent_id, {
      provider: run.config.provider,
      model: run.config.model,
      systemPrompt: run.config.system_prompt,
      strategy: run.config.strategy,
      repoIntel: run.config.repo_intel,
      skillIds: run.config.skills.map((s) => s.id),
    });
    if (!saved) throw new NotFoundError('Agent not found');
    return { version: saved.version };
  }

  private async promotability(
    workspaceId: string,
    run: EvalRunDetail,
  ): Promise<{ promotable: boolean; hint: string | null }> {
    const agent = run.agent_id ? await this.deps.agents.getById(workspaceId, run.agent_id) : undefined;
    if (!agent || !run.config) return { promotable: false, hint: 'The agent no longer exists' };
    if (isSameConfig(run.config, await this.currentConfig(agent))) {
      return { promotable: false, hint: MSG_ALREADY_CURRENT };
    }
    return { promotable: true, hint: null };
  }

  // ---- dashboards ----------------------------------------------------------

  async agentDashboard(workspaceId: string, agentId: string): Promise<EvalAgentDashboard> {
    const agent = await this.requireAgent(workspaceId, agentId);
    const [runs, counts] = await Promise.all([
      this.store.listRuns(workspaceId, { kind: 'agent', id: agentId }, EVAL_RUN_LIST_LIMIT),
      this.store.caseCounts(workspaceId, 'agent'),
    ]);
    const done = runs.filter(hasMetrics); // newest first
    const [latest, previous] = [done[0] ?? null, done[1] ?? null];
    const trend = [...done].reverse().map((r) => ({
      run_id: r.id,
      started_at: r.started_at,
      recall: r.metrics.recall,
      precision: r.metrics.precision,
      grounding_pass_rate: r.metrics.grounding_pass_rate,
      model: r.model,
      agent_version: r.agent_version,
      dataset_version: r.dataset_version,
      cost_usd: r.cost_usd,
      trials: r.trials,
    }));
    return {
      agent_id: agent.id,
      agent_name: agent.name,
      cases_total: counts.get(agentId)?.total ?? 0,
      cases_confirmed: counts.get(agentId)?.confirmed ?? 0,
      latest,
      deltas: latest ? deltas(latest.metrics, previous?.metrics ?? null) : null,
      drops: latest ? metricDrops(latest.metrics, previous?.metrics ?? null) : [],
      trend,
      runs,
      dataset_warning: datasetWarning(trend),
    };
  }

  /** `GET /skills/:id/eval-dashboard`: latest done run + deltas, history, dataset warning, host choices. */
  async skillDashboard(workspaceId: string, skillId: string): Promise<EvalSkillDashboard> {
    const skill = await this.requireSkill(workspaceId, skillId);
    const owner: EvalOwner = { kind: 'skill', id: skill.id };
    const [runs, counts, candidates] = await Promise.all([
      this.store.listRuns(workspaceId, owner, EVAL_RUN_LIST_LIMIT),
      this.store.caseCounts(workspaceId, 'skill'),
      this.store.hostCandidates(workspaceId, skill.id),
    ]);
    const done = runs.filter(hasMetrics); // newest first
    const [latest, previous] = [done[0] ?? null, done[1] ?? null];
    return {
      skill_id: skill.id,
      skill_name: skill.name,
      cases_total: counts.get(skill.id)?.total ?? 0,
      cases_confirmed: counts.get(skill.id)?.confirmed ?? 0,
      latest,
      deltas: latest ? deltas(latest.metrics, previous?.metrics ?? null) : null,
      runs,
      dataset_warning: datasetWarning(runs),
      hosts: hostOptions(candidates).map((h) => ({ id: h.id, name: h.name })),
      default_host_agent_id: defaultHostId(candidates),
    };
  }

  async overview(workspaceId: string): Promise<EvalOverview> {
    const [agents, counts, latest, recent, skills, latestSkill] = await Promise.all([
      this.deps.agents.list(workspaceId),
      this.store.caseCounts(workspaceId, 'agent'),
      this.store.latestDonePerAgent(workspaceId),
      this.store.recentRuns(workspaceId, EVAL_OVERVIEW_RECENT_RUNS),
      this.store.skillsWithCases(workspaceId),
      this.store.latestDonePerSkill(workspaceId),
    ]);
    return {
      agents: agents.map((a) => ({
        agent_id: a.id,
        agent_name: a.name,
        model: a.model,
        cases_confirmed: counts.get(a.id)?.confirmed ?? 0,
        latest: latest.get(a.id) ?? null,
      })),
      skills: skills.map((s) => ({
        skill_id: s.id,
        skill_name: s.name,
        cases_total: s.total,
        cases_confirmed: s.confirmed,
        latest: latestSkill.get(s.id) ?? null,
      })),
      recent_runs: recent,
    };
  }

  // ---- helpers -------------------------------------------------------------

  private async requireAgent(workspaceId: string, agentId: string): Promise<AgentRow> {
    const agent = await this.deps.agents.getById(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    return agent;
  }

  private async requireSkill(workspaceId: string, skillId: string): Promise<SkillForEval> {
    const skill = await this.store.getSkill(workspaceId, skillId);
    if (!skill) throw new NotFoundError('Skill not found');
    return skill;
  }

  private async requireCase(workspaceId: string, id: string): Promise<StoredCase> {
    const c = await this.store.getCase(workspaceId, id);
    if (!c) throw new NotFoundError('Eval case not found');
    return c;
  }

  /** The agent's current config in snapshot shape (effective skills only, as reviews use them). */
  private async currentConfig(agent: AgentRow): Promise<EvalConfigSnapshot> {
    const skills = await this.deps.agents.effectiveSkills(agent.id);
    return {
      system_prompt: agent.systemPrompt,
      provider: agent.provider,
      model: agent.model,
      strategy: agent.strategy,
      repo_intel: agent.repoIntel,
      skills: skills.map((l) => ({ id: l.skill.id, name: l.skill.name, body: l.skill.body })),
    };
  }
}
