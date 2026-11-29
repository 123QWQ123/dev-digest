/**
 * Shared formatting for model-picker dropdowns: turns a model's live pricing +
 * context window into a compact label like
 *   `deepseek/deepseek-v4-flash — $0.14/$0.28 per 1M · 1M ctx`
 * or, for a static (approximate) price, `claude-sonnet-5-5 — ≈$2.00/$10.00 per 1M`.
 *
 * Used by the agent editor (ConfigTab) and the Settings → Feature Models picker
 * so both render OpenRouter prices identically.
 */

/** A model with optional live pricing (USD per 1M tokens) and context window. */
export interface PricedModel {
  id: string;
  pricing?: { promptPerM: number; completionPerM: number } | null;
  /** Static, approximate price (OpenAI/Anthropic don't expose prices) — rendered with "≈". */
  pricingApprox?: boolean | null;
  contextLength?: number | null;
}

/** Compact USD-per-1M formatter for the model price label. */
const fmt = (n: number) => (n === 0 ? "0" : n < 1 ? n.toFixed(3) : n.toFixed(2));

/** Compact token-count formatter for the context window (e.g. 1048576 → "1M"). */
const ctx = (n: number) => (n >= 1_000_000 ? `${Math.round(n / 1_000_000)}M` : `${Math.round(n / 1000)}k`);

/** Build the model dropdown label: price + context window when available. */
export function modelLabel(m: PricedModel): string {
  const parts: string[] = [];
  if (m.pricing) {
    const approx = m.pricingApprox ? "≈" : "";
    parts.push(`${approx}$${fmt(m.pricing.promptPerM)}/$${fmt(m.pricing.completionPerM)} per 1M`);
  }
  if (m.contextLength) parts.push(`${ctx(m.contextLength)} ctx`);
  return parts.length ? `${m.id} — ${parts.join(" · ")}` : m.id;
}

/**
 * Picker order: free models, then paid ones cheapest → most expensive (by input +
 * output price per 1M), then models with no known price. Ties keep the
 * provider's order (stable sort).
 */
export function compareByPrice(a: PricedModel, b: PricedModel): number {
  if (!a.pricing || !b.pricing) return Number(!a.pricing) - Number(!b.pricing);
  const total = (p: { promptPerM: number; completionPerM: number }) => p.promptPerM + p.completionPerM;
  return total(a.pricing) - total(b.pricing);
}

/** Build SearchableSelect/SelectInput options (sorted by `compareByPrice`); priced models get a rich label. */
export function toModelOptions(
  models: PricedModel[] | undefined,
): (string | { value: string; label: string })[] {
  const sorted = [...(models ?? [])].sort(compareByPrice);
  return sorted.map((m) =>
    m.pricing || m.contextLength ? { value: m.id, label: modelLabel(m) } : m.id,
  );
}
