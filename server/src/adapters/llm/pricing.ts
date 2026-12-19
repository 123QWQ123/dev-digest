/**
 * cost discipline — per-provider/model pricing table (USD per 1M tokens).
 * Unknown models return null cost (explicitly flagged), per spec.
 */
interface Price {
  in: number;
  out: number;
}

const PRICING: Record<string, Price> = {
  // Prices for the models the provider APIs list. Neither OpenAI's nor
  // Anthropic's /models returns prices, so these are a STATIC snapshot (USD per
  // 1M tokens, standard tier, no batch/cache discounts), taken from the public
  // OpenRouter catalogue and spot-checked against the vendors' pricing pages on
  // 2026-11-28. The UI marks them "≈". Refresh when vendors change prices.

  // OpenAI
  'gpt-6.2-astra': { in: 8.0, out: 40.0 },
  'gpt-6.2-sol': { in: 2.0, out: 10.0 },
  'gpt-6.1-sol': { in: 2.0, out: 10.0 },
  'gpt-6.1-terra': { in: 1.0, out: 5.0 },
  'gpt-6-astra': { in: 10.0, out: 50.0 },
  'gpt-6-sol': { in: 2.0, out: 10.0 },
  'gpt-6-luna': { in: 0.1, out: 0.5 },
  'gpt-5.6-sol': { in: 4.0, out: 20.0 }, // promo rate; list price is $5/$30
  'gpt-5.6-terra': { in: 2.0, out: 12.0 },
  'gpt-5.6-luna': { in: 0.2, out: 1.2 },
  'gpt-5.5': { in: 5.0, out: 30.0 },
  'gpt-5.5-pro': { in: 30.0, out: 180.0 },
  'gpt-5.4': { in: 2.5, out: 15.0 },
  'gpt-5.4-pro': { in: 30.0, out: 180.0 },
  'gpt-5.4-mini': { in: 0.75, out: 4.5 },
  'gpt-5.4-nano': { in: 0.2, out: 1.25 },
  'gpt-5.3-codex': { in: 1.75, out: 14.0 },
  'gpt-5.2': { in: 1.75, out: 14.0 },
  'gpt-5.2-pro': { in: 21.0, out: 168.0 },
  'gpt-5.1': { in: 1.25, out: 10.0 },
  'gpt-5': { in: 1.25, out: 10.0 },
  'gpt-5-pro': { in: 15.0, out: 120.0 },
  'gpt-5-mini': { in: 0.25, out: 2.0 },
  'gpt-5-nano': { in: 0.05, out: 0.4 },
  'gpt-4.1': { in: 2.0, out: 8.0 },
  'gpt-4.1-mini': { in: 0.4, out: 1.6 },
  'gpt-4.1-nano': { in: 0.1, out: 0.4 },
  'gpt-4o': { in: 2.5, out: 10.0 },
  'gpt-4o-mini': { in: 0.15, out: 0.6 },
  o3: { in: 2.0, out: 8.0 },
  'text-embedding-3-small': { in: 0.02, out: 0 },

  // Anthropic (API ids use dashes: claude-sonnet-5-5)
  'claude-fable-5-2': { in: 8.0, out: 40.0 },
  'claude-fable-5-1': { in: 10.0, out: 50.0 },
  'claude-fable-5': { in: 10.0, out: 50.0 },
  'claude-opus-5-5': { in: 4.0, out: 20.0 },
  'claude-opus-5': { in: 5.0, out: 25.0 },
  'claude-sonnet-5-5': { in: 2.0, out: 10.0 },
  'claude-sonnet-5': { in: 2.0, out: 10.0 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5 }, // ≤100k-token prompts; longer prompts cost 5×
  'claude-opus-4-8': { in: 5.0, out: 25.0 },
  'claude-opus-4-7': { in: 5.0, out: 25.0 },
  'claude-opus-4-6': { in: 5.0, out: 25.0 },
  'claude-sonnet-4-6': { in: 3.0, out: 15.0 },
  'claude-haiku-4-5': { in: 1.0, out: 5.0 },
  'claude-3-5-sonnet-latest': { in: 3.0, out: 15.0 },
  'claude-3-5-haiku-latest': { in: 0.8, out: 4.0 },
  'claude-3-opus-latest': { in: 15.0, out: 75.0 },

  // OpenRouter (CI runner, cheap models) — fallback only: live OpenRouter
  // prices (PriceBook) win once cached. Unknown slugs → null cost (flagged).
  'z-ai/glm-4.7-flash': { in: 0, out: 0 }, // free baseline for evals
  'deepseek/deepseek-v4-flash': { in: 0.14, out: 0.28 },
  'z-ai/glm-4.7-flashx': { in: 0.15, out: 0.4 },
  'minimax/minimax-m2.5': { in: 0.3, out: 1.2 },
  'z-ai/glm-5.1': { in: 0.6, out: 2.2 },
};

/** Dated snapshot ids (`gpt-4.1-2025-04-14`, `claude-haiku-4-5-20251001`) price as their base id. */
const DATE_SUFFIX = /-(\d{4}-\d{2}-\d{2}|\d{8})$/;

/**
 * OpenRouter `:free` variants (`nvidia/nemotron-3.5-super-vl:free`) cost $0 by
 * definition, so they price as free even before the live PriceBook is warm or
 * when the OpenRouter catalogue can't be reached — never as "unknown".
 */
const FREE_SUFFIX = ':free';
const FREE: Price = { in: 0, out: 0 };

function lookup(model: string): Price | undefined {
  if (model.endsWith(FREE_SUFFIX)) return FREE;
  return PRICING[model] ?? PRICING[model.replace(DATE_SUFFIX, '')];
}

export function estimateCost(model: string, tokensIn: number, tokensOut: number): number | null {
  const p = lookup(model);
  if (!p) return null;
  return (tokensIn * p.in + tokensOut * p.out) / 1_000_000;
}

/**
 * Static price for a model-picker entry (USD per 1M tokens), flagged
 * `pricingApprox` so the UI shows "≈". Empty when the model isn't in the table.
 */
export function staticPricing(
  model: string,
): { pricing: { promptPerM: number; completionPerM: number }; pricingApprox: true } | Record<string, never> {
  const p = lookup(model);
  return p ? { pricing: { promptPerM: p.in, completionPerM: p.out }, pricingApprox: true } : {};
}
