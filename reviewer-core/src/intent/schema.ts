import { z } from 'zod';
import { IntentConfidence } from '@devdigest/shared';

/**
 * Structured output of the intent classifier. No `.max()` here on purpose:
 * strict json_schema support for maxLength/maxItems differs per provider, so
 * the limits are stated in the prompt and enforced afterwards by `clampIntent`.
 */
export const IntentResult = z.object({
  summary: z.string().describe('One or two sentences: what this PR sets out to change and why.'),
  in_scope: z.array(z.string()).describe('Things this PR is expected to change.'),
  out_of_scope: z
    .array(z.string())
    .describe('Things explicitly or evidently NOT part of this PR (pre-existing or unrelated).'),
  confidence: IntentConfidence.describe('How well the sources define the intent.'),
  confidence_note: z.string().describe('One short sentence explaining the confidence.'),
});
export type IntentResult = z.infer<typeof IntentResult>;

/** Schema name sent to the provider (`json_schema.name` / mock fixtures key). */
export const INTENT_SCHEMA_NAME = 'Intent';

/** The intent as the reviewer prompt consumes it. */
export interface ReviewIntent {
  summary: string;
  in_scope: string[];
  out_of_scope: string[];
  confidence: IntentConfidence;
}

export const INTENT_SUMMARY_MAX_CHARS = 300;
export const INTENT_LIST_MAX_ITEMS = 7;
export const INTENT_ITEM_MAX_CHARS = 200;

const clip = (s: string, max: number): string => {
  const t = s.trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

const clipList = (items: string[]): string[] =>
  items
    .map((i) => clip(i, INTENT_ITEM_MAX_CHARS))
    .filter((i) => i.length > 0)
    .slice(0, INTENT_LIST_MAX_ITEMS);

/** Enforce the length limits the LLM schema cannot express. Pure. */
export function clampIntent(result: IntentResult): IntentResult {
  return {
    ...result,
    summary: clip(result.summary, INTENT_SUMMARY_MAX_CHARS),
    in_scope: clipList(result.in_scope),
    out_of_scope: clipList(result.out_of_scope),
  };
}
