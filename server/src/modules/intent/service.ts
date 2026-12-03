import type {
  GitClient,
  GitHubClient,
  IntentSource,
  LLMProvider,
  PrIntent,
  Provider,
  StructuredRequest,
  StructuredResult,
  UnifiedDiff,
} from '@devdigest/shared';
import {
  INTENT_SCHEMA_NAME,
  INTENT_SYSTEM_PROMPT,
  IntentResult,
  buildIntentPrompt,
  clampIntent,
  computeConfidence,
  diffOutline,
  finalConfidence,
  type ConfidenceSource,
  type IntentPromptInput,
} from '@devdigest/reviewer-core';
import {
  AppError,
  ConfigError,
  ConflictError,
  ExternalServiceError,
  NotFoundError,
} from '../../platform/errors.js';
import type { FeatureModelResolver } from '../settings/index.js';
import { loadDiff } from '../_shared/diff-loader.js';
import {
  INTENT_MAX_TOKENS,
  INTENT_TEMPERATURE,
  MAX_COMMITS,
  MAX_COMMITS_CHARS,
  MAX_DESCRIPTION_CHARS,
  MAX_SOURCE_CHARS,
  OUTLINE_MAX_FILES,
  OUTLINE_MAX_HUNKS_PER_FILE,
  inFlightKey,
} from './constants.js';
import { parseDocRefs, parseIssueRefs } from './domain/refs.js';
import { capText, commitsBlock, toPrIntent } from './helpers.js';
import type { IntentRepository, PullRow, RepoRow } from './repository.js';

export interface IntentLogger {
  warn(obj: unknown, msg?: string): void;
  info(obj: unknown, msg?: string): void;
}

/** Result of `getOrDerive`: the intent plus how it was obtained and its token accounting. */
export interface IntentOutcome {
  intent: PrIntent;
  /** `hit` = fresh stored intent reused; `derived` = a classifier call (ours or joined). */
  cache: 'hit' | 'derived';
  promptTokens: Record<string, number>;
}

export interface InFlightEntry {
  promise: Promise<IntentOutcome>;
  /** A manual `force` derivation — a second one is rejected with 409. */
  force: boolean;
}

export interface IntentDeps {
  llm: (id: Provider) => Promise<LLMProvider>;
  git: () => GitClient;
  github: () => Promise<GitHubClient>;
  resolveModel: FeatureModelResolver;
  countTokens: (text: string) => number;
  /** In-flight derivations by `pr_id:head_sha` (shared across requests and review runs). */
  inFlight: Map<string, InFlightEntry>;
  log: IntentLogger;
}

/**
 * M3 — Intent layer. Derives `{summary, in_scope, out_of_scope}` for a PR head
 * with ONE cheap structured call, caches it per head SHA and shares it with the
 * review pipeline. Every source is untrusted and reaches the model only inside
 * `<untrusted>` blocks; logs and the stored `sources` carry refs and counts,
 * never content.
 */
export class IntentService {
  constructor(
    private deps: IntentDeps,
    private repo: IntentRepository,
  ) {}

  async get(workspaceId: string, prId: string): Promise<PrIntent | null> {
    const pull = await this.requirePull(workspaceId, prId);
    const stored = await this.repo.getIntent(pull.id);
    return stored ? toPrIntent(stored, pull.headSha) : null;
  }

  /** Manual derive (`POST /pulls/:id/intent`). */
  async derive(workspaceId: string, prId: string, opts: { force?: boolean }): Promise<PrIntent> {
    const pull = await this.requirePull(workspaceId, prId);
    const repoRow = await this.requireRepo(workspaceId, pull.repoId);
    const diff = () => loadDiff({ git: this.deps.git() }, this.repo, pull, repoRow);
    const out = await this.run(workspaceId, pull, repoRow, diff, {
      force: opts.force === true,
      manual: true,
    });
    return out.intent;
  }

  /** Review-time entry: reuse a fresh intent, join an in-flight derivation, or derive. */
  async getOrDerive(
    workspaceId: string,
    pull: PullRow,
    repoRow: RepoRow,
    diff: UnifiedDiff,
  ): Promise<IntentOutcome> {
    return this.run(workspaceId, pull, repoRow, async () => diff, { force: false, manual: false });
  }

  // ---------------------------------------------------------------------------

  /**
   * One in-flight promise per `pr_id:head_sha`. The check-and-set is synchronous
   * (no `await` between them) so concurrent callers cannot both start a derivation.
   */
  private run(
    workspaceId: string,
    pull: PullRow,
    repoRow: RepoRow,
    diff: () => Promise<UnifiedDiff>,
    mode: { force: boolean; manual: boolean },
  ): Promise<IntentOutcome> {
    const { inFlight } = this.deps;
    const key = inFlightKey(pull.id, pull.headSha);
    const running = inFlight.get(key);
    if (running) {
      if (mode.manual && mode.force && running.force) {
        return Promise.reject(
          new ConflictError('An intent derivation is already running for this PR', {
            code: 'intent_in_progress',
          }),
        );
      }
      return running.promise.then((o) => ({ ...o, cache: 'derived' as const }));
    }
    const entry: InFlightEntry = {
      force: mode.manual && mode.force,
      promise: (async (): Promise<IntentOutcome> => {
        if (!mode.force) {
          const stored = await this.repo.getIntent(pull.id);
          if (stored && stored.headSha === pull.headSha) {
            return {
              intent: toPrIntent(stored, pull.headSha),
              cache: 'hit',
              promptTokens: stored.promptTokens,
            };
          }
        }
        return this.derivation(workspaceId, pull, repoRow, await diff());
      })().finally(() => {
        if (inFlight.get(key) === entry) inFlight.delete(key);
      }),
    };
    inFlight.set(key, entry);
    return entry.promise;
  }

  private async derivation(
    workspaceId: string,
    pull: PullRow,
    repoRow: RepoRow,
    diff: UnifiedDiff,
  ): Promise<IntentOutcome> {
    const gathered = await this.gatherSources(pull, repoRow, diff);
    const messages = buildIntentPrompt(gathered.prompt);
    const promptTokens: Record<string, number> = {
      system: this.deps.countTokens(INTENT_SYSTEM_PROMPT),
      ...gathered.tokensByKind,
    };

    const choice = await this.deps.resolveModel(workspaceId, 'review_intent');
    const llm = await this.resolveLlm(choice.provider);
    const res = await this.callModel(llm, {
      model: choice.model,
      schema: IntentResult,
      schemaName: INTENT_SCHEMA_NAME,
      messages,
      temperature: INTENT_TEMPERATURE,
      maxTokens: INTENT_MAX_TOKENS,
      requireParameters: true,
    });

    const result = clampIntent(res.data);
    const confidence = finalConfidence(
      computeConfidence(gathered.confidenceSources, pull.body ?? ''),
      result.confidence,
    );
    const stored = await this.repo.upsertIntent(pull.id, {
      summary: result.summary,
      inScope: result.in_scope,
      outOfScope: result.out_of_scope,
      headSha: pull.headSha,
      confidence,
      sources: gathered.sources,
      promptTokens,
      provider: choice.provider,
      model: choice.model,
      tokensIn: res.tokensIn,
      tokensOut: res.tokensOut,
      costUsd: res.costUsd,
    });

    // Refs, counts and cost only — never description / issue / plan text.
    this.deps.log.info(
      {
        prId: pull.id,
        provider: choice.provider,
        model: choice.model,
        confidence,
        sources: gathered.sources.map((s) => ({
          kind: s.kind,
          ref: s.ref,
          tokens: s.tokens,
          status: s.status,
        })),
        promptTokens,
        tokensIn: res.tokensIn,
        tokensOut: res.tokensOut,
        costUsd: res.costUsd,
      },
      'intent: derived',
    );
    return { intent: toPrIntent(stored, pull.headSha), cache: 'derived', promptTokens };
  }

  /** Collect every source, capped and token-counted. A source that cannot be read is `unresolved`. */
  private async gatherSources(
    pull: PullRow,
    repoRow: RepoRow,
    diff: UnifiedDiff,
  ): Promise<{
    prompt: IntentPromptInput;
    sources: IntentSource[];
    confidenceSources: ConfidenceSource[];
    tokensByKind: Record<string, number>;
  }> {
    const { countTokens } = this.deps;
    const sources: IntentSource[] = [];
    const confidenceSources: ConfidenceSource[] = [];
    const tokensByKind: Record<string, number> = {};
    const used = (
      kind: IntentSource['kind'],
      ref: string | null,
      text: string,
      truncated: boolean,
    ) => {
      const tokens = countTokens(text);
      sources.push({ kind, ref, chars: text.length, tokens, status: truncated ? 'truncated' : 'used' });
      tokensByKind[kind] = (tokensByKind[kind] ?? 0) + tokens;
    };
    const unresolved = (kind: IntentSource['kind'], ref: string | null) => {
      sources.push({ kind, ref, chars: 0, tokens: 0, status: 'unresolved' });
    };

    const prompt: IntentPromptInput = { title: pull.title };
    used('title', null, pull.title, false);

    const body = (pull.body ?? '').trim();
    if (body) {
      const d = capText(body, MAX_DESCRIPTION_CHARS);
      prompt.description = d.text;
      used('description', null, d.text, d.truncated);
    }

    // ---- linked issues (GitHub). Unavailable → unresolved, never fatal. -------
    const issueRefs = parseIssueRefs(body);
    const isStrong = issueRefs.strong.length > 0;
    const issueNumbers = isStrong ? issueRefs.strong : issueRefs.weak != null ? [issueRefs.weak] : [];
    const repoRef = { owner: repoRow.owner, name: repoRow.name };
    if (issueNumbers.length > 0) {
      const issues: { ref: string; text: string }[] = [];
      let client: GitHubClient | null = null;
      try {
        client = await this.deps.github();
      } catch {
        client = null;
      }
      for (const n of issueNumbers) {
        const ref = `#${n}`;
        try {
          if (!client) throw new Error('GitHub unavailable');
          const issue = await client.getIssue(repoRef, n);
          const c = capText(`${issue.title}\n\n${issue.body ?? ''}`.trim(), MAX_SOURCE_CHARS);
          issues.push({ ref, text: c.text });
          used('issue', ref, c.text, c.truncated);
          confidenceSources.push({
            kind: 'issue',
            status: c.truncated ? 'truncated' : 'used',
            strong: isStrong,
          });
        } catch {
          unresolved('issue', ref);
          confidenceSources.push({ kind: 'issue', status: 'unresolved', strong: isStrong });
        }
      }
      if (issues.length > 0) prompt.issues = issues;
    }

    // ---- plan / spec files at the PR head (local clone only) -------------------
    const docRefs = parseDocRefs(body, repoRef);
    if (docRefs.docs.length > 0) {
      const docs: NonNullable<IntentPromptInput['docs']> = [];
      let fetched = false;
      if (repoRow.clonePath) {
        try {
          await this.deps.git().fetchPullHead(repoRef, pull.number);
          fetched = true;
        } catch {
          fetched = false;
        }
      }
      for (const doc of docRefs.docs) {
        let text = '';
        if (fetched) {
          try {
            text = await this.deps.git().readFileAt(repoRef, `pr-${pull.number}`, doc.path);
          } catch {
            text = ''; // real git throws on a missing file, the mock returns '' — both mean "missing"
          }
        }
        if (text.trim().length === 0) {
          unresolved(doc.kind, doc.path);
          confidenceSources.push({ kind: doc.kind, status: 'unresolved' });
          continue;
        }
        const c = capText(text, MAX_SOURCE_CHARS);
        docs.push({ kind: doc.kind, ref: doc.path, text: c.text });
        used(doc.kind, doc.path, c.text, c.truncated);
        confidenceSources.push({ kind: doc.kind, status: c.truncated ? 'truncated' : 'used' });
      }
      if (docs.length > 0) prompt.docs = docs;
    }

    // ---- external links: never fetched, host only ------------------------------
    for (const host of docRefs.external) {
      unresolved('external', host);
      confidenceSources.push({ kind: 'external', status: 'unresolved' });
    }

    // ---- commits + diff outline -------------------------------------------------
    const commits = commitsBlock(
      await this.repo.listCommitMessages(pull.id),
      MAX_COMMITS,
      MAX_COMMITS_CHARS,
    );
    if (commits) {
      prompt.commits = commits;
      used('commits', null, commits, false);
    }
    const outline = diffOutline(diff, {
      maxFiles: OUTLINE_MAX_FILES,
      maxHunksPerFile: OUTLINE_MAX_HUNKS_PER_FILE,
    });
    if (outline) {
      prompt.outline = outline;
      used('outline', null, outline, false);
    }

    return { prompt, sources, confidenceSources, tokensByKind };
  }

  private async resolveLlm(provider: Provider): Promise<LLMProvider> {
    try {
      return await this.deps.llm(provider);
    } catch (err) {
      if (err instanceof ConfigError) {
        throw new AppError('llm_key_missing', `No API key configured for ${provider}`, 422, {
          provider,
        });
      }
      throw err;
    }
  }

  /** Classifier failures are an upstream problem → 502 (never a 500). */
  private async callModel<T>(
    llm: LLMProvider,
    req: StructuredRequest<T>,
  ): Promise<StructuredResult<T>> {
    try {
      return await llm.completeStructured(req);
    } catch (err) {
      if (err instanceof AppError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      const status =
        typeof err === 'object' && err !== null && 'status' in err ? (err as { status: unknown }).status : undefined;
      const hint =
        status === 404
          ? ' — no endpoint supports strict structured output for this model; pick another model in Settings → Models'
          : '';
      throw new ExternalServiceError(`Intent model call failed: ${msg}${hint}`);
    }
  }

  private async requirePull(workspaceId: string, prId: string): Promise<PullRow> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    return pull;
  }

  private async requireRepo(workspaceId: string, repoId: string): Promise<RepoRow> {
    const repo = await this.repo.getRepo(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    return repo;
  }
}
