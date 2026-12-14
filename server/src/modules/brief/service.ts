import type {
  BlastRadius,
  BlastRadiusReport,
  FeatureModelChoice,
  GitHubClient,
  Intent,
  LLMProvider,
  PrBriefRecord,
  PrIntent,
  Provider,
} from '@devdigest/shared';
import {
  BRIEF_SCHEMA_NAME,
  BriefResult,
  buildBriefPrompt,
  type BriefPromptInput,
} from '@devdigest/reviewer-core';
import { AppError, ConfigError, NotFoundError } from '../../platform/errors.js';
import type { FeatureModelResolver } from '../settings/index.js';
import type { BriefDocsResolver } from '../context/index.js';
import { parseIssueRefs } from '../intent/index.js';
import { BRIEF_MAX_INPUT_TOKENS, BRIEF_MAX_OUTPUT_TOKENS, BRIEF_TIMEOUT_MS } from './constants.js';
import { fitBudget } from './domain/budget.js';
import { failureReason, type BriefFailureReason } from './domain/failure-reason.js';
import {
  blastForPrompt,
  fileFacts,
  fileSnapshot,
  groundingIndex,
  missingInputs,
} from './domain/facts.js';
import { groundBrief } from './domain/ground.js';
import type { BriefRepository, PrSnapshot } from './repository.js';

export interface BriefLogger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

export type BriefRepo = Pick<BriefRepository, 'prExists' | 'readSnapshot' | 'getRepo' | 'getBrief' | 'upsertBrief'>;

export interface BriefDeps {
  llm: (id: Provider) => Promise<LLMProvider>;
  github: () => Promise<GitHubClient>;
  resolveModel: FeatureModelResolver;
  /** Stored intent of the PR (never derives). */
  intent: { get(workspaceId: string, prId: string): Promise<PrIntent | null> };
  /** Blast report from the precomputed index; may throw. */
  blast: (repoId: string, paths: string[]) => Promise<BlastRadiusReport>;
  docs: BriefDocsResolver;
  countTokens: (text: string) => number;
  /** Generations in flight by pr_id (shared across requests of this process). */
  inFlight: Set<string>;
  log: BriefLogger;
}

const GENERATION_FAILED = 'The brief model call failed';
const TOO_LARGE = 'The PR is too large to brief within the input budget';

/** Fixed-message class name for the log line only — never the error text (AC-47). */
const errorClass = (err: unknown): string => (err instanceof Error ? err.name : typeof err);

/**
 * PR Brief use case. ONE bounded structured model call over pre-computed facts of a SHA-bound PR
 * snapshot. Nothing from the provider (message, raw output) reaches the response or the logs.
 */
export class BriefService {
  constructor(
    private deps: BriefDeps,
    private repo: BriefRepo,
  ) {}

  async get(workspaceId: string, prId: string): Promise<PrBriefRecord | null> {
    if (!(await this.repo.prExists(workspaceId, prId))) throw new NotFoundError('Pull request not found');
    return (await this.repo.getBrief(prId)) ?? null;
  }

  async generate(workspaceId: string, prId: string): Promise<PrBriefRecord> {
    const snap = await this.repo.readSnapshot(workspaceId, prId);
    if (!snap) throw new NotFoundError('Pull request not found');

    // Synchronous check-and-set: no await between them, so two requests cannot both pass.
    const { inFlight } = this.deps;
    if (inFlight.has(prId)) {
      throw new AppError('brief_in_progress', 'A brief is already being generated for this PR', 409);
    }
    inFlight.add(prId);
    try {
      return await this.run(workspaceId, snap);
    } finally {
      inFlight.delete(prId);
    }
  }

  // ---------------------------------------------------------------------------

  private async run(workspaceId: string, snap: PrSnapshot): Promise<PrBriefRecord> {
    const choice = await this.deps.resolveModel(workspaceId, 'risk_brief');
    const llm = await this.resolveLlm(choice);

    const repoRow = await this.repo.getRepo(workspaceId, snap.repoId);
    if (!repoRow) throw new NotFoundError('Repo not found');
    const paths = snap.files.map((f) => f.path);

    const [intent, blast, issue, docs] = await Promise.all([
      this.deps.intent.get(workspaceId, snap.prId).catch((): null => null),
      this.deps.blast(snap.repoId, paths).catch((): 'error' => 'error'),
      this.linkedIssue(snap.body, repoRow),
      this.deps.docs(workspaceId, snap.repoId),
    ]);

    const facts = fileFacts(snap.files);
    const missing = missingInputs(intent, blast);
    const blastData = blast !== 'error' && !missing.includes('blast') ? blast : null;
    const input: BriefPromptInput = {
      title: snap.title,
      ...(snap.body?.trim() ? { description: snap.body } : {}),
      ...(intent ? { intent: { intent: intent.intent, in_scope: intent.in_scope, out_of_scope: intent.out_of_scope } } : {}),
      ...(blastData ? { blast: blastForPrompt(blastData) } : {}),
      ...(issue ? { issue } : {}),
      ...(docs.length > 0 ? { docs } : {}),
      files: facts,
    };

    const fit = fitBudget(input, this.deps.countTokens, BRIEF_MAX_INPUT_TOKENS);
    if (!fit.ok) {
      this.logFailed(snap.prId, choice, 'BriefInputTooLarge', 'input_too_large', null, 0);
      throw new AppError('brief_input_too_large', TOO_LARGE, 422);
    }

    const result = await this.callModel(llm, choice, snap.prId, fit.input, fit.inputTokens);

    // After the call returned, any failure still ends the generation with exactly one (failed) log line.
    try {
      return await this.finish(snap, choice, result, fit, { facts, blastData, intent, missing });
    } catch (err) {
      this.logFailed(snap.prId, choice, errorClass(err), failureReason(err), result.costUsd, fit.inputTokens, result);
      // Never rethrow: the global handler would echo the raw message (AC-47).
      throw new AppError('brief_generation_failed', GENERATION_FAILED, 502);
    }
  }

  /** Ground, persist and log the success line of a generation whose model call already returned. */
  private async finish(
    snap: PrSnapshot,
    choice: FeatureModelChoice,
    result: Awaited<ReturnType<BriefService['callModel']>>,
    fit: { inputTokens: number; trimmed: PrBriefRecord['trimmed_inputs']; input: BriefPromptInput },
    ctx: {
      facts: ReturnType<typeof fileFacts>;
      blastData: BlastRadiusReport | null;
      intent: PrIntent | null;
      missing: PrBriefRecord['missing_inputs'];
    },
  ): Promise<PrBriefRecord> {
    const { facts, blastData, intent, missing } = ctx;
    const { risks, review_focus } = groundBrief(result.data, groundingIndex(facts, blastData));
    const record: PrBriefRecord = {
      pr_id: snap.prId,
      head_sha: snap.snapshotSha,
      generated_at: new Date().toISOString(),
      intent: intent ? toIntent(intent) : null,
      blast: blastData ? toBlastRadius(keepCallers(blastData, fit.input.blast?.callers.length)) : null,
      risks: { risks },
      history: { history: [] },
      summary: result.data.summary,
      review_focus,
      missing_inputs: missing,
      intent_stale: intent !== null && intent.head_sha !== snap.snapshotSha,
      trimmed_inputs: fit.trimmed,
      file_snapshot: fileSnapshot(snap.files.length, snap.filesCount),
      provider: choice.provider,
      model: result.model,
      tokens_in: result.tokensIn,
      tokens_out: result.tokensOut,
      cost_usd: result.costUsd,
    };
    await this.repo.upsertBrief(snap.prId, record, result.costUsd);

    this.deps.log.info(
      {
        prId: snap.prId,
        provider: choice.provider,
        model: result.model,
        attempts: result.attempts,
        inputTokens: fit.inputTokens,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        costUsd: result.costUsd,
        errorClass: null,
      },
      'brief: generated',
    );
    return record;
  }

  /** One bounded call: no repair request, one deadline that both times out and aborts upstream. */
  private async callModel(
    llm: LLMProvider,
    choice: FeatureModelChoice,
    prId: string,
    input: BriefPromptInput,
    inputTokens: number,
  ) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('brief deadline')), BRIEF_TIMEOUT_MS);
    try {
      return await llm.completeStructured({
        model: choice.model,
        schema: BriefResult,
        schemaName: BRIEF_SCHEMA_NAME,
        messages: buildBriefPrompt(input),
        temperature: 0.2,
        maxTokens: BRIEF_MAX_OUTPUT_TOKENS,
        timeoutMs: BRIEF_TIMEOUT_MS,
        maxRetries: 0,
        requireParameters: true,
        signal: controller.signal,
      });
    } catch (err) {
      // Never rethrow: provider errors carry raw output / upstream text (AC-47).
      this.logFailed(prId, choice, errorClass(err), failureReason(err), null, inputTokens);
      throw new AppError('brief_generation_failed', GENERATION_FAILED, 502);
    } finally {
      clearTimeout(timer);
    }
  }

  private logFailed(
    prId: string,
    choice: FeatureModelChoice,
    errClass: string,
    reason: BriefFailureReason,
    costUsd: number | null,
    inputTokens: number,
    call?: { attempts: number; tokensIn: number; tokensOut: number; model: string },
  ): void {
    this.deps.log.warn(
      {
        prId,
        provider: choice.provider,
        model: call?.model ?? choice.model,
        attempts: call?.attempts ?? null,
        inputTokens,
        tokensIn: call?.tokensIn ?? null,
        tokensOut: call?.tokensOut ?? null,
        costUsd,
        errorClass: errClass,
        reason,
      },
      'brief: failed',
    );
  }

  private async resolveLlm(choice: FeatureModelChoice): Promise<LLMProvider> {
    try {
      return await this.deps.llm(choice.provider);
    } catch (err) {
      if (err instanceof ConfigError) {
        throw new AppError('llm_key_missing', `No API key configured for ${choice.provider}`, 422, {
          provider: choice.provider,
        });
      }
      throw err;
    }
  }

  /** First strong ref, else the weak `#N`; any failure just omits the issue. */
  private async linkedIssue(
    body: string | null,
    repo: { owner: string; name: string },
  ): Promise<{ ref: string; text: string } | undefined> {
    const refs = parseIssueRefs(body ?? '');
    const n = refs.strong[0] ?? refs.weak;
    if (n === null || n === undefined) return undefined;
    try {
      const issue = await (await this.deps.github()).getIssue({ owner: repo.owner, name: repo.name }, n);
      const text = `${issue.title}\n\n${issue.body ?? ''}`.trim();
      return text ? { ref: `#${n}`, text } : undefined;
    } catch {
      return undefined;
    }
  }
}

const toIntent = (i: PrIntent): Intent => ({ intent: i.intent, in_scope: i.in_scope, out_of_scope: i.out_of_scope });

/** The report as the model saw it: only the first `keep` callers (prompt order) survive a `blast_callers` trim. */
function keepCallers(report: BlastRadiusReport, keep: number | undefined): BlastRadiusReport {
  if (keep === undefined) return report;
  let left = keep;
  return {
    ...report,
    downstream: report.downstream.map((d) => {
      const callers = d.callers.slice(0, left);
      left -= callers.length;
      return { ...d, callers };
    }),
  };
}

const toBlastRadius = (b: BlastRadiusReport): BlastRadius => ({
  changed_symbols: b.changed_symbols,
  downstream: b.downstream.map((d) => ({
    symbol: d.symbol,
    callers: d.callers,
    endpoints_affected: d.endpoints_affected,
    crons_affected: d.crons_affected,
  })),
  summary: b.summary,
});
