import type { Provider, RunEventKind, UnifiedDiff } from '@devdigest/shared';
import { formatSkill } from '@devdigest/reviewer-core';
import type { Container } from '../../platform/container.js';
import type { AgentRow, PullRow } from '../../db/rows.js';
import type { ProjectContextResolver, RunContextResult } from '../context/index.js';
import { taskLine } from './helpers.js';

/** The container members the builder uses (explicit deps, not a service locator). */
export type ContextBuilderDeps = Pick<Container, 'llm' | 'repoIntel'>;

/** Narration sink. `RunLogger` satisfies it; evals pass a silent one. */
export interface ContextLog {
  info(msg: string): void;
  step<T>(label: string, fn: () => Promise<T>, opts?: { kind?: RunEventKind }): Promise<T>;
}

/** A skill that reaches the prompt (live link set, or frozen into an eval snapshot). */
export interface ContextSkill {
  id: string;
  name: string;
  body: string;
  /** Absent for snapshot skills. */
  version?: number;
}

/** The PR fields the builder reads (a full `PullRow` satisfies it). */
export type ContextPull = Pick<PullRow, 'repoId' | 'number' | 'title' | 'author'>;

export interface BuildContextInput {
  workspaceId: string;
  agent: Pick<AgentRow, 'id' | 'provider' | 'repoIntel'>;
  diff: UnifiedDiff;
  /** PR the diff belongs to. Repo-dependent parts (repo-intel, project docs, PR task line) need it. */
  pull?: ContextPull;
  /** Replaces the live effective-skill lookup (eval runs use the frozen snapshot). */
  skills?: ContextSkill[];
  log: ContextLog;
}

export interface ReviewContext {
  llm: Awaited<ReturnType<Container['llm']>>;
  skills: ContextSkill[];
  projectContext: RunContextResult;
  callers?: string;
  repoMap?: string;
  task: string;
  /** True when repo-dependent context (repo-intel digests / project docs) could be built. */
  repoContext: boolean;
}

/** Task line for a diff with no PR behind it (manual eval cases). */
const GENERIC_TASK =
  'Review this diff. Report only the distinct, high-value findings you can defend, each citing an exact ' +
  'file and line range that appears in the diff. Zero findings is a valid result.';

const EMPTY_PROJECT_CONTEXT: RunContextResult = { included: [], entries: [], totalTokens: 0 };

/**
 * Assembles everything around the diff that a review prompt needs (provider,
 * repo-intel digests, effective skills, project documents). Shared by real
 * reviews and eval runs so both see the same context; persistence stays with
 * the callers.
 */
export class ReviewContextBuilder {
  constructor(
    private deps: ContextBuilderDeps,
    private agents: Pick<Container['agentsRepo'], 'effectiveSkills'>,
    private projectContext: ProjectContextResolver,
  ) {}

  async build(input: BuildContextInput): Promise<ReviewContext> {
    const { agent, diff, pull, log } = input;
    // container.llm throws if the provider key is missing — callers persist that as a failed run.
    const llm = await log.step(
      `Resolving ${agent.provider} provider`,
      () => this.deps.llm(agent.provider as Provider),
      { kind: 'tool' },
    );

    // Per-agent repo-intel toggle: an opt-out skips all enrichment entirely.
    const repoIntelOn = agent.repoIntel !== false;
    if (!repoIntelOn) log.info('Repo intel disabled for this agent — skipping context enrichment');
    const withRepo = repoIntelOn && pull !== undefined;

    const callers = withRepo ? await this.buildCallersDigest(pull.repoId, diff, log) : undefined;
    const repoMap = withRepo ? await this.buildRepoMapDigest(pull.repoId, log) : undefined;
    const rankNote = withRepo ? await this.buildRankNote(pull.repoId, diff, log) : '';
    const task = pull ? taskLine(pull) + rankNote : GENERIC_TASK;

    // Only the effective set (link enabled AND skill enabled), in link order.
    const skills: ContextSkill[] =
      input.skills ??
      (await this.agents.effectiveSkills(agent.id)).map((l) => ({
        id: l.skill.id,
        name: l.skill.name,
        body: l.skill.body,
        version: l.skill.version,
      }));
    if (skills.length > 0) {
      log.info(`Applying ${skills.length} skill(s): ${skills.map((s) => s.name).join(', ')}`);
    }

    // Documents attached to this agent (and its skills) for the PR's repo; the resolver never throws.
    const projectContext = pull
      ? await this.projectContext(
          input.workspaceId,
          pull.repoId,
          agent.id,
          skills.map((s) => ({ id: s.id, name: s.name })),
        )
      : EMPTY_PROJECT_CONTEXT;
    if (projectContext.error) {
      log.info(`Project context unavailable, continuing without it: ${projectContext.error}`);
    } else if (projectContext.entries.length > 0) {
      const missing = projectContext.entries.filter((e) => e.status === 'missing').length;
      log.info(
        `Project context: ${projectContext.included.length} spec(s) injected, ${missing} missing, ` +
          `${projectContext.totalTokens} tokens`,
      );
    }

    return {
      llm,
      skills,
      projectContext,
      ...(callers ? { callers } : {}),
      ...(repoMap ? { repoMap } : {}),
      task,
      repoContext: pull !== undefined,
    };
  }

  /** Callers-of-changed-symbols digest; `undefined` when nothing should be added (never fatal). */
  private async buildCallersDigest(
    repoId: string,
    diff: UnifiedDiff,
    log: ContextLog,
  ): Promise<string | undefined> {
    const changedFiles = diff.files.map((f) => f.path);
    if (changedFiles.length === 0) return undefined;
    let rows;
    try {
      rows = await this.deps.repoIntel.getCallerSignatures(repoId, changedFiles, 10);
    } catch (err) {
      log.info(`callers digest: repoIntel failed — ${(err as Error).message}`);
      return undefined;
    }
    if (rows.length === 0) return undefined;

    const byFile = new Map<string, string[]>();
    for (const r of rows) {
      const lines = byFile.get(r.file) ?? [];
      lines.push(`- \`${r.symbol}\` — ${r.signature}`);
      byFile.set(r.file, lines);
    }
    const out: string[] = [];
    for (const [file, lines] of byFile) {
      out.push(`### ${file}`);
      out.push(...lines);
    }
    log.info(`callers digest: ${rows.length} caller signature(s) attached`);
    return out.join('\n');
  }

  /** Cached repo skeleton; `undefined` when repo-intel is off / the repo isn't indexed. */
  private async buildRepoMapDigest(repoId: string, log: ContextLog): Promise<string | undefined> {
    try {
      const map = await this.deps.repoIntel.getRepoMap(repoId);
      if (map.degraded || map.text.trim().length === 0) return undefined;
      log.info(`repo map: ${map.tokens} token(s) attached (cached=${map.cached})`);
      return map.text;
    } catch (err) {
      log.info(`repo map: repoIntel failed — ${(err as Error).message}`);
      return undefined;
    }
  }

  /** "N of M changed files are top-5%" note appended to the task; '' when off / none hot. */
  private async buildRankNote(repoId: string, diff: UnifiedDiff, log: ContextLog): Promise<string> {
    const changedFiles = diff.files.map((f) => f.path);
    if (changedFiles.length === 0) return '';
    try {
      const ranks = await this.deps.repoIntel.getFileRank(repoId, changedFiles);
      if (ranks.length === 0) return '';
      const hot = ranks.filter((r) => r.percentile >= 95);
      if (hot.length === 0) return '';
      log.info(`file rank: ${hot.length}/${changedFiles.length} changed file(s) in top 5%`);
      return `\n\n${hot.length} of ${changedFiles.length} changed file(s) are in the top 5% most-depended-on (high blast risk) — prioritise their correctness.`;
    } catch {
      return '';
    }
  }
}

/** The context parts that `reviewPullRequest` takes, omit-when-empty (same contract as before the extraction). */
export function contextToReviewInput(ctx: ReviewContext) {
  return {
    ...(ctx.callers ? { callers: ctx.callers } : {}),
    ...(ctx.repoMap ? { repoMap: ctx.repoMap } : {}),
    ...(ctx.skills.length > 0 ? { skills: ctx.skills.map((s) => formatSkill(s.name, s.body)) } : {}),
    ...(ctx.projectContext.included.length > 0
      ? {
          specs: ctx.projectContext.included.map((d) => ({
            label: d.path,
            content: d.content,
            group: d.type,
          })),
        }
      : {}),
  };
}
