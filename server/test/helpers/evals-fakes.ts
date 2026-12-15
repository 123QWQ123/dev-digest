import { vi } from 'vitest';
import type { EvalCaseCreate, EvalCaseLastResult, EvalConfigSnapshot, EvalRunDetail, EvalRunSummary, Finding, GitClient, PrIntent, Review } from '@devdigest/shared';
import type { AgentRow, SkillRow } from '../../src/db/rows.js';
import { MockLLMProvider } from '../../src/adapters/mocks.js';
import { EvalsService, type EvalsAgents } from '../../src/modules/evals/service.js';
import { EvalRunExecutor, type EvalContextBuilder } from '../../src/modules/evals/run-executor.js';
import { pickLastResult } from '../../src/modules/evals/domain/last-results.js';
import { lastResultOfCheck, type FinishedCheck } from '../../src/modules/evals/domain/case-check.js';
import type { HostCandidate } from '../../src/modules/evals/domain/skill-host.js';
import {
  CaseCheckInProgressError,
  RunInProgressError,
  type CompleteCheckInput,
  type CompleteRunInput,
  type CreateCheckInput,
  type CreateRunInput,
  type EvalOwner,
  type EvalsStore,
  type ExecutionCheck,
  type ExecutionRun,
  type FindingForCase,
  type NewCase,
  type SkillForEval,
  type StoredCase,
} from '../../src/modules/evals/ports.js';

/** Shared in-memory fakes of the evals tests (service, case checks): no DB, no network, no model. */
export const WS = 'ws1';
export const AGENT = 'agent1';
export const PATCH = '@@ -1,1 +1,2 @@\n export const a = 1;\n+export const b = 2;';
export const DIFF = `diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n${PATCH}`;

/** A finding the mock model returns: cites src/a.ts line 2, which is in the diff. */
export const FINDING: Finding = {
  id: 'f-out', severity: 'WARNING', category: 'bug', title: 'b is unused', file: 'src/a.ts',
  start_line: 2, end_line: 2, rationale: 'r', suggestion: null, confidence: 0.9, kind: 'finding', scope: null,
};
export const review = (findings: Finding[]): Review => ({ verdict: 'comment', summary: 's', score: 70, findings });

export const finding = (over: Partial<FindingForCase> = {}): FindingForCase => ({
  findingId: 'fi1', agentId: AGENT, prId: 'pr1', title: 'b is unused', file: 'src/a.ts', startLine: 2, endLine: 2,
  severity: 'WARNING', category: 'bug', acceptedAt: new Date(), dismissedAt: null, ...over,
});

/** In-memory EvalsStore: enough behaviour (dataset counter, unique running run) for the use cases. */
/** One stored single-case check of the fake store. */
export class FakeCheck {
  caseId: string;
  agentId: string;
  config: EvalConfigSnapshot;
  case: CreateCheckInput['case'];
  status: 'running' | 'done' | 'failed' = 'running';
  startedAt = new Date();
  done?: CompleteCheckInput;
  error: string | null = null;
  durationMs: number | null = null;
  constructor(public id: string, input: CreateCheckInput) {
    this.caseId = input.caseId;
    this.agentId = input.agentId;
    this.config = input.config;
    this.case = input.case;
  }
  finished(): FinishedCheck {
    return {
      status: this.status === 'failed' ? 'failed' : 'done',
      startedAt: this.startedAt,
      pass: this.done?.pass ?? null,
      found: this.done?.found ?? null,
      violated: this.done?.violated ?? null,
      gotFindings: this.done?.gotFindings ?? null,
      noRepoContext: this.done?.noRepoContext ?? false,
      error: this.error,
      costUsd: this.done?.costUsd ?? null,
      durationMs: this.done?.durationMs ?? this.durationMs,
    };
  }
}

export class FakeStore implements EvalsStore {
  findings = new Map<string, FindingForCase>([['fi1', finding()]]);
  prFiles: { path: string; patch: string | null }[] = [{ path: 'src/a.ts', patch: PATCH }];
  cases = new Map<string, StoredCase>();
  version = 0;
  /** The skill's own dataset counter (S7/AC-5), separate from the agent's `version`. */
  skillVersion = 0;
  runs = new Map<string, ExecutionRun & { error?: string; metrics?: CompleteRunInput; datasetVersion: number; datasetHash: string; agentVersion: number | null; input: CreateRunInput }>();
  agentGone = false;
  skillGone = false;
  hostGone = false;
  /** Skills known to the store (SPEC-07); `getSkill` reads from here. */
  skills = new Map<string, SkillForEval>([[SKILL, skillForEval()]]);
  /** Skills that were in the prompt of the review a finding came from. */
  reviewSkillList: { id: string; name: string }[] = [];
  hosts: HostCandidate[] = [{ id: AGENT, name: 'Agent', version: 3, hasSkillEffective: false }];
  /** What `listRuns` returns (newest first) and `latestDonePerSkill` offers. */
  summaries: EvalRunSummary[] = [];
  latestSkill = new Map<string, EvalRunSummary>();
  seq = 0;
  async findingForCase(_w: string, id: string) { return this.findings.get(id); }
  async getPrFiles() { return this.prFiles; }
  pullBody: string | null = null;
  async getPull() { return { id: 'pr1', repoId: 'repo1', number: 1, title: 't', author: 'a', body: this.pullBody, base: 'main', headSha: 'sha1' }; }
  async getRepo() { return { owner: 'o', name: 'n' }; }
  private ownerCases(owner: EvalOwner) { return [...this.cases.values()].filter((c) => c.ownerKind === owner.kind && c.ownerId === owner.id); }
  private versionOf(kind: string) { return kind === 'skill' ? this.skillVersion : this.version; }
  private bumpOf(kind: string) { if (kind === 'skill') this.skillVersion++; else this.version++; }
  async confirmedSnapshot(_w: string, owner: EvalOwner) { return { cases: this.ownerCases(owner).filter((c) => c.status === 'confirmed'), datasetVersion: this.versionOf(owner.kind) }; }
  async listCases(_w: string, owner: EvalOwner) { return this.ownerCases(owner); }
  async getCase(_w: string, id: string) { return this.cases.get(id); }
  private insert(input: NewCase): StoredCase {
    const c: StoredCase = {
      id: `case${++this.seq}`, workspaceId: WS, ownerKind: input.ownerKind, ownerId: input.ownerId, name: input.name, kind: input.kind,
      status: input.status, sourceFindingId: input.sourceFindingId ?? null, prId: input.prId ?? null, file: input.file,
      startLine: input.startLine, endLine: input.endLine, severity: input.severity ?? null, category: input.category ?? null,
      title: input.title ?? null, notes: input.notes ?? null, inputDiff: input.inputDiff, createdAt: new Date(), updatedAt: new Date(),
    };
    this.cases.set(c.id, c);
    return c;
  }
  async createCase(_w: string, input: NewCase, bump: boolean) { if (bump) this.bumpOf(input.ownerKind); return this.insert(input); }
  async createFromFinding(_w: string, input: NewCase, bump: boolean) {
    const existing = [...this.cases.values()].find((c) => c.sourceFindingId === input.sourceFindingId);
    if (existing) return { case: existing, created: false };
    if (bump) this.bumpOf(input.ownerKind);
    return { case: this.insert(input), created: true };
  }
  async updateCase(_w: string, id: string, v: Parameters<EvalsStore['updateCase']>[2], bump: boolean) {
    const c = this.cases.get(id);
    if (!c) return undefined;
    Object.assign(c, v);
    if (bump) this.bumpOf(c.ownerKind);
    return c;
  }
  async deleteCase(_w: string, id: string, bump: boolean) {
    const kind = this.cases.get(id)?.ownerKind ?? 'agent';
    if (bump) this.bumpOf(kind);
    for (const [k, v] of this.checks) if (v.caseId === id) this.checks.delete(k);
    return this.cases.delete(id);
  }
  async datasetVersion(_w: string, owner: EvalOwner) { return this.versionOf(owner.kind); }
  /** Single-case checks (S6 section G); a deleted case drops its checks like the FK cascade. */
  checks = new Map<string, FakeCheck>();
  async lastResults(_w: string, owner: EvalOwner) {
    const out = new Map<string, EvalCaseLastResult>();
    for (const c of this.ownerCases(owner)) {
      const finished = [...this.checks.values()].filter((k) => k.caseId === c.id && k.status !== 'running');
      const last = finished.sort((x, y) => y.startedAt.getTime() - x.startedAt.getTime())[0];
      const picked = pickLastResult(null, last ? { result: lastResultOfCheck(last.finished()), startedAt: last.startedAt } : null, c.updatedAt);
      if (picked) out.set(c.id, picked);
    }
    return out;
  }
  async createCheck(_w: string, input: CreateCheckInput) {
    if ([...this.checks.values()].some((k) => k.caseId === input.caseId && k.status === 'running')) throw new CaseCheckInProgressError();
    const id = `check${++this.seq}`;
    this.checks.set(id, new FakeCheck(id, input));
    return id;
  }
  async getExecutionCheck(id: string): Promise<ExecutionCheck | undefined> {
    const k = this.checks.get(id);
    return k && { id, workspaceId: WS, caseId: k.caseId, agentId: k.agentId, status: k.status, config: k.config, case: k.case };
  }
  async checkAgentAlive() { return !this.agentGone; }
  async completeCheck(id: string, input: CompleteCheckInput) {
    const k = this.checks.get(id);
    if (!k || !this.cases.has(k.caseId) || k.status !== 'running') return;
    k.status = 'done';
    k.done = input;
  }
  async failCheck(id: string, error: string, durationMs: number | null) {
    const k = this.checks.get(id);
    if (!k || !this.cases.has(k.caseId) || k.status !== 'running') return;
    k.status = 'failed';
    k.error = error;
    k.durationMs = durationMs;
  }
  async failOrphanedChecks() { return 0; }
  async runningCheckCaseIds(_w: string, caseIds: string[]) {
    return new Set([...this.checks.values()].filter((k) => k.status === 'running' && caseIds.includes(k.caseId)).map((k) => k.caseId));
  }
  async caseCounts(_w: string, kind: string) {
    const out = new Map<string, { total: number; confirmed: number }>();
    for (const c of this.cases.values()) {
      if (c.ownerKind !== kind) continue;
      const n = out.get(c.ownerId) ?? { total: 0, confirmed: 0 };
      out.set(c.ownerId, { total: n.total + 1, confirmed: n.confirmed + (c.status === 'confirmed' ? 1 : 0) });
    }
    return out;
  }
  async getSkill(_w: string, id: string) { return this.skills.get(id); }
  async reviewSkills() { return this.reviewSkillList; }
  async hostCandidates() { return this.hosts; }
  async skillsWithCases() {
    const counts = await this.caseCounts(WS, 'skill');
    return [...counts].map(([id, n]) => ({ id, name: this.skills.get(id)?.name ?? id, ...n }));
  }
  /** One running run per agent and per skill (the two partial unique indexes); the two kinds never block each other. */
  private runKey(input: { ownerKind: string; agentId: string | null; skill?: { skillId: string } }) {
    return input.ownerKind === 'skill' ? `skill:${input.skill?.skillId}` : `agent:${input.agentId}`;
  }
  async createRunning(_w: string, input: CreateRunInput) {
    if ([...this.runs.values()].some((r) => r.status === 'running' && this.runKey(r.input) === this.runKey(input))) throw new RunInProgressError();
    const id = `run${++this.seq}`;
    this.runs.set(id, { id, workspaceId: WS, ownerKind: input.ownerKind, agentId: input.agentId, skillId: input.skill?.skillId ?? null,
      hostAgentId: input.skill?.hostAgentId ?? null, status: 'running', trials: input.trials, config: input.config,
      cases: input.cases, datasetVersion: input.datasetVersion, datasetHash: input.datasetHash, agentVersion: input.agentVersion, input });
    return id;
  }
  async getExecutionRun(id: string) { return this.runs.get(id); }
  async runOwnersAlive(id: string) {
    const r = this.runs.get(id);
    if (r?.ownerKind === 'skill') {
      if (this.skillGone) return { ok: false as const, reason: 'skill' as const };
      return this.hostGone ? { ok: false as const, reason: 'host' as const } : { ok: true as const };
    }
    return this.agentGone ? { ok: false as const, reason: 'agent' as const } : { ok: true as const };
  }
  async completeRun(id: string, input: CompleteRunInput) { const r = this.runs.get(id)!; r.status = 'done'; r.metrics = input; }
  async failRun(id: string, error: string) { const r = this.runs.get(id)!; r.status = 'failed'; r.error = error; }
  async failOrphanedRuns() { return 0; }
  async listRuns() { return this.summaries; }
  runDetails = new Map<string, EvalRunDetail>();
  async getRunDetail(_w: string, id: string) { return this.runDetails.get(id); }
  async recentRuns() { return []; }
  async latestDonePerAgent() { return new Map(); }
  async latestDonePerSkill() { return this.latestSkill; }
}

export const agentRow = (over: Partial<AgentRow> = {}): AgentRow => ({
  id: AGENT, workspaceId: WS, name: 'Agent', description: '', provider: 'openai', model: 'gpt-4.1', systemPrompt: 'PROMPT',
  outputSchema: null, strategy: 'single-pass', ciFailOn: 'never', repoIntel: true, enabled: true, version: 3, createdBy: null,
  createdAt: new Date(), ...over,
});

export const SKILL = 'sk-under-test';
/** The skill whose evals SPEC-07 tests run (version 4, so history can show a version other than 1). */
export const skillForEval = (over: Partial<SkillForEval> = {}): SkillForEval => ({
  id: SKILL, name: 'under-test', body: 'SKILL BODY', version: 4, enabled: true, ...over,
});

export const skillRow = (): SkillRow => ({
  id: 'sk1', workspaceId: WS, name: 'skill', description: '', type: 'custom', source: 'manual', body: 'BODY', enabled: true,
  version: 1, evidenceFiles: null, createdAt: new Date(), updatedAt: new Date(),
});

export const GIT_FAIL: Pick<GitClient, 'diff'> = { diff: async () => { throw new Error('no clone'); } };

export function setup(opts: {
  llm?: MockLLMProvider; store?: FakeStore; contexts?: EvalContextBuilder; agent?: AgentRow | null;
  git?: Pick<GitClient, 'diff'>; intent?: PrIntent | null; now?: () => number;
} = {}) {
  const store = opts.store ?? new FakeStore();
  const llm = opts.llm ?? new MockLLMProvider('openai', { structuredBySchema: { Review: review([FINDING]) } });
  const built: { pull: unknown; skills: unknown; agent: unknown }[] = [];
  const contexts: EvalContextBuilder = opts.contexts ?? {
    build: async (input) => {
      built.push({ pull: input.pull, skills: input.skills, agent: input.agent });
      return { llm, skills: input.skills ?? [], projectContext: { included: [], entries: [], totalTokens: 0 }, task: 'task', repoContext: input.pull !== undefined };
    },
  };
  const log = { info: vi.fn(), error: vi.fn() };
  const executor = new EvalRunExecutor(store, contexts, { get: async () => opts.intent ?? null }, log, opts.now);
  const gate: { release: () => void; wait: Promise<void> } = (() => {
    let release = () => {};
    const wait = new Promise<void>((r) => (release = r));
    return { release, wait };
  })();
  const executed: Promise<void>[] = [];
  const holdExecutor = {
    execute: (id: string) => { const p = gate.wait.then(() => executor.execute(id)); executed.push(p); return p; },
    executeCheck: (id: string) => { const p = gate.wait.then(() => executor.executeCheck(id)); executed.push(p); return p; },
  };
  const agents = {
    getById: async (_w: string, id: string) => (id === AGENT && opts.agent !== null ? (opts.agent ?? agentRow()) : undefined),
    list: async () => [agentRow()],
    listEnabled: async () => [agentRow(), agentRow({ id: 'agent2', name: 'No cases' })],
    effectiveSkills: async () => [{ skill: skillRow(), order: 0, enabled: true }],
    promoteConfig: vi.fn<EvalsAgents['promoteConfig']>(async () => ({ version: 4 })),
  } satisfies EvalsAgents;
  const svc = new EvalsService({ agents, executor: holdExecutor, git: opts.git ?? GIT_FAIL, log }, store);
  const settle = async () => { gate.release(); await Promise.all(executed); };
  return { svc, store, llm, built, agents, settle, log };
}

export const editorBody = (over: Partial<EvalCaseCreate> = {}): EvalCaseCreate => ({
  name: 'Manual case', diff: DIFF, kind: 'must_find', file: 'src/a.ts', start_line: 2, end_line: 2, ...over,
});
