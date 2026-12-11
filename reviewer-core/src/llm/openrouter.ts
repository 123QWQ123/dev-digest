import OpenAI from 'openai';
import type {
  LLMProvider,
  ModelInfo,
  CompletionRequest,
  CompletionResult,
  StructuredRequest,
  StructuredResult,
} from '@devdigest/shared';
import { toJsonSchema, parseWithRepair } from './structured.js';

/**
 * The single OpenAI-compatible structured provider, owned by the engine because
 * BOTH consumers need it: the CI runner (the GitHub Action runs reviewer-core
 * directly) and the studio server's openrouter path. Centralizing it here means
 * session grouping, the no-choices guard, request timeouts, and the
 * parse-with-repair loop live in ONE place instead of being duplicated.
 *
 * OpenRouter is OpenAI-compatible, so we drive it with the OpenAI SDK pointed at
 * its baseURL. Only completeStructured is needed by reviewPullRequest; the rest
 * are stubs. Cost attribution is INJECTED (`estimateCost`) so the engine stays
 * free of a pricing table — the server passes its own, the runner passes none.
 */

const NOT_SUPPORTED = 'OpenRouterProvider only implements completeStructured';

/**
 * Output cap when the request sets none. Without max_tokens OpenRouter reserves credits for the
 * model's whole output limit (e.g. 65 536 on Claude Sonnet 5.5) and answers 402 on a small balance.
 * A review answer is ~1.5k tokens; the rest is room for reasoning, which counts toward the cap.
 */
export const DEFAULT_MAX_TOKENS = 16_000;

export interface OpenRouterProviderOptions {
  /** OpenAI-compatible base URL (default: OpenRouter). */
  baseURL?: string;
  /** Provider id for traces/gating (default 'openrouter'). */
  id?: 'openai' | 'openrouter';
  /** Per-request timeout (ms) — the SDK retries on timeout/5xx/429 with backoff. */
  timeoutMs?: number;
  maxRetries?: number;
  /** Injected cost estimator; returns USD or null when the model is unknown. */
  estimateCost?: (model: string, tokensIn: number, tokensOut: number) => number | null;
}

export class OpenRouterProvider implements LLMProvider {
  readonly id: 'openai' | 'openrouter';
  private client: OpenAI;
  private baseURL: string;
  private apiKey: string;
  private estimateCost?: OpenRouterProviderOptions['estimateCost'];

  constructor(apiKey: string, opts: OpenRouterProviderOptions = {}) {
    this.id = opts.id ?? 'openrouter';
    this.apiKey = apiKey;
    this.baseURL = opts.baseURL ?? 'https://openrouter.ai/api/v1';
    this.estimateCost = opts.estimateCost;
    this.client = new OpenAI({
      apiKey,
      baseURL: this.baseURL,
      timeout: opts.timeoutMs ?? 90_000,
      maxRetries: opts.maxRetries ?? 2,
    });
  }

  async completeStructured<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    const jsonSchema = toJsonSchema(req.schema, req.schemaName);
    const maxRetries = req.maxRetries ?? 2;
    const messages = [...req.messages];
    let tokensIn = 0;
    let tokensOut = 0;
    let costFromApi: number | null = null;
    let lastRaw = '';

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      // An aborted call never starts another request (retry / schema repair).
      req.signal?.throwIfAborted();
      const res = await this.client.chat.completions.create(
          {
          model: req.model,
          messages,
          // Claude 4.7+ rejects temperature; with require_parameters OpenRouter would find no endpoint.
          ...(acceptsTemperature(req.model) ? { temperature: req.temperature ?? 0 } : {}),
          max_tokens: req.maxTokens ?? DEFAULT_MAX_TOKENS,
          response_format: {
            type: 'json_schema',
            json_schema: { name: req.schemaName, schema: jsonSchema.schema, strict: true },
          },
          // OpenRouter session grouping — extra body field (spread is exempt from
          // excess-property checks). Only sent when talking to OpenRouter.
          ...(this.id === 'openrouter' && req.sessionId ? { session_id: req.sessionId } : {}),
          // OpenRouter usage accounting — ask it to return the REAL generation
          // cost (USD) in `usage.cost`, instead of estimating from a price book.
          ...(this.id === 'openrouter' ? { usage: { include: true } } : {}),
          // OpenRouter provider routing — only endpoints that honour every request
          // parameter (strict json_schema). Opt-in per request.
          ...(this.id === 'openrouter' && req.requireParameters
            ? { provider: { require_parameters: true } }
            : {}),
        },
        {
          ...(req.signal ? { signal: req.signal } : {}),
          ...(req.timeoutMs ? { timeout: req.timeoutMs } : {}),
        },
      );

      // OpenRouter can return HTTP 200 with no `choices` (an upstream provider
      // error / moderation / free-tier limit in the body) — surface it.
      const choice = res.choices?.[0];
      if (!choice) {
        const errMsg = (res as unknown as { error?: { message?: string } }).error?.message;
        throw new Error(`OpenRouter returned no choices for ${req.schemaName}${errMsg ? `: ${errMsg}` : ''}`);
      }
      lastRaw = choice.message?.content ?? '';
      tokensIn += res.usage?.prompt_tokens ?? 0;
      tokensOut += res.usage?.completion_tokens ?? 0;
      // `usage.cost` is an OpenRouter extension (USD), absent from the OpenAI SDK type.
      const apiCost = (res.usage as { cost?: number } | null | undefined)?.cost;
      if (typeof apiCost === 'number') costFromApi = (costFromApi ?? 0) + apiCost;

      const parsed = parseWithRepair(req.schema, lastRaw);
      if (parsed.ok) {
        return {
          data: parsed.data,
          model: req.model,
          tokensIn,
          tokensOut,
          costUsd: costFromApi ?? this.estimateCost?.(req.model, tokensIn, tokensOut) ?? null,
          raw: lastRaw,
          attempts: attempt,
        };
      }
      messages.push({ role: 'assistant', content: lastRaw });
      messages.push({ role: 'user', content: parsed.repromptMessage });
    }
    throw new Error(`OpenRouter structured output failed schema validation for ${req.schemaName}`);
  }

  /**
   * List models with pricing from the OpenRouter `/models` endpoint (the OpenAI
   * SDK's models.list strips the `pricing` field, so we fetch raw). Prices are
   * converted from per-token to USD per 1M tokens; cheapest output first.
   */
  async listModels(): Promise<ModelInfo[]> {
    const res = await fetch(`${this.baseURL}/models`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    if (!res.ok) throw new Error(`OpenRouter /models returned ${res.status}`);
    const json = (await res.json()) as {
      data?: Array<{
        id: string;
        name?: string;
        context_length?: number;
        pricing?: { prompt?: string; completion?: string };
        architecture?: { output_modalities?: string[] };
      }>;
    };
    // `:batch` variants are served only by OpenRouter's Batch API; chat/completions
    // answers 404 ("cannot be used with the chat/completions endpoint"), so they
    // must never be offered in a model picker. Non-text generators (music, image,
    // video) can't produce a review, so they are dropped too.
    const usable = (json.data ?? []).filter(
      (m) => !isBatchOnly(m.id) && !isNonTextOutput(m.id, m.architecture?.output_modalities),
    );
    const models: ModelInfo[] = usable.map((m) => {
      const prompt = Number(m.pricing?.prompt);
      const completion = Number(m.pricing?.completion);
      // OpenRouter uses -1 as a sentinel for variable-priced router pseudo-models
      // (openrouter/auto etc.) — treat negatives as "unknown" so they don't show
      // as $-1000000 and don't sort to the top of the cheapest list.
      const pricing =
        Number.isFinite(prompt) && Number.isFinite(completion) && prompt >= 0 && completion >= 0
          ? { promptPerM: prompt * 1_000_000, completionPerM: completion * 1_000_000 }
          : null;
      return {
        id: m.id,
        provider: 'openrouter' as const,
        label: m.name ?? null,
        pricing,
        contextLength: m.context_length ?? null,
      };
    });
    return models.sort(
      (a, b) => (a.pricing?.completionPerM ?? Infinity) - (b.pricing?.completionPerM ?? Infinity),
    );
  }
  async complete(_req: CompletionRequest): Promise<CompletionResult> {
    throw new Error(NOT_SUPPORTED);
  }
  async embed(_texts: string[]): Promise<number[][]> {
    throw new Error(NOT_SUPPORTED);
  }
}

/**
 * False for Anthropic Claude 4.7 and later (`anthropic/claude-opus-4.7`, `anthropic/claude-sonnet-5.5`, …):
 * they accept only the default sampling, and OpenRouter lists no `temperature` in their
 * `supported_parameters`. Older Claude ids and every other vendor keep it.
 */
export function acceptsTemperature(id: string): boolean {
  const m = /^anthropic\/claude-[a-z]+-(\d+)(?:\.(\d+))?/.exec(id);
  if (!m) return true;
  const major = Number(m[1]);
  const minor = Number(m[2] ?? 0);
  return major < 4 || (major === 4 && minor < 7);
}

/** OpenRouter model ids usable only through the Batch API (e.g. `anthropic/claude-haiku-5.5:batch`). */
export function isBatchOnly(id: string): boolean {
  return id.endsWith(':batch');
}

/**
 * True for a model that also generates audio/image/video (`google/lyria-*` music,
 * `*-image` models) — useless for a text review, and token prices of $0 can hide
 * per-output pricing (Lyria bills per song). `openrouter/*` routers (`auto`,
 * `auto-code`) are kept: they pick a text model per request. A model without
 * `output_modalities` is kept (unknown ≠ non-text).
 */
export function isNonTextOutput(id: string, outputModalities: string[] | undefined): boolean {
  if (id.startsWith('openrouter/') || !outputModalities?.length) return false;
  return outputModalities.some((m) => m !== 'text');
}
