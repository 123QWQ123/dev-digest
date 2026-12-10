import type { RiskSeverity } from '@devdigest/shared';

/** Hard cap on the cl100k input tokens of any provider request of one generation (AC-9, AC-44). */
export const BRIEF_MAX_INPUT_TOKENS = 8_000;
/** Caps applied after grounding (AC-21, AC-22). */
export const MAX_RISKS = 8;
export const MAX_FOCUS = 10;
/** One deadline: times the call out AND aborts the upstream request. */
export const BRIEF_TIMEOUT_MS = 60_000;
export const BRIEF_MAX_OUTPUT_TOKENS = 2_500;

/** Sort rank of a risk severity (high first). */
export const SEVERITY_ORDER: Record<RiskSeverity, number> = { high: 0, medium: 1, low: 2 };
