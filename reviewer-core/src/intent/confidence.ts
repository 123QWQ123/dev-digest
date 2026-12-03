import type { IntentConfidence, IntentSourceKind } from '@devdigest/shared';

export interface ConfidenceSource {
  kind: IntentSourceKind;
  status: 'used' | 'truncated' | 'unresolved';
  /** Issues only: false for a weak (bare `#N`) reference. Default true. */
  strong?: boolean;
}

/** A description shorter than this carries no real statement of intent. */
export const MEANINGFUL_DESCRIPTION_CHARS = 40;

const RANK: Record<IntentConfidence, number> = { low: 0, medium: 1, high: 2 };

/**
 * Deterministic confidence from what was actually found:
 * high = meaningful description + a resolved strong issue / plan / spec;
 * medium = meaningful description only; low = otherwise.
 * Any unresolved plan/spec/external reference caps the result at medium.
 */
export function computeConfidence(
  sources: ConfidenceSource[],
  descriptionText: string,
): IntentConfidence {
  const meaningful = descriptionText.trim().length >= MEANINGFUL_DESCRIPTION_CHARS;
  if (!meaningful) return 'low';
  const resolved = (s: ConfidenceSource) => s.status !== 'unresolved';
  const strong = sources.some(
    (s) =>
      resolved(s) &&
      ((s.kind === 'issue' && s.strong !== false) || s.kind === 'plan' || s.kind === 'spec'),
  );
  const capped = sources.some(
    (s) => s.status === 'unresolved' && (s.kind === 'plan' || s.kind === 'spec' || s.kind === 'external'),
  );
  return strong && !capped ? 'high' : 'medium';
}

/** The lower of the deterministic and the model's own confidence (model can only lower). */
export function finalConfidence(
  deterministic: IntentConfidence,
  model: IntentConfidence,
): IntentConfidence {
  return RANK[model] < RANK[deterministic] ? model : deterministic;
}
