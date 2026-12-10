import { z } from 'zod';
import { RiskSeverity, SmartDiffRole } from '@devdigest/shared';

/**
 * Structured output of the PR brief call. Strict json_schema: every key is required,
 * absent values are `null` (never optional). No `.max()` — limits are stated in the
 * prompt and enforced by the server after grounding (caps on risks / focus items).
 */
export const BriefResult = z.object({
  summary: z.string().describe('Two or three sentences: what this PR does and why it matters to a reviewer.'),
  risks: z
    .array(
      z.object({
        kind: z.string().describe('Short category, e.g. security, dependency, performance, correctness, data.'),
        title: z.string().describe('Short title of the risk area.'),
        explanation: z.string().describe('Why this is risky, in one or two sentences.'),
        severity: RiskSeverity,
        refs: z
          .array(
            z.object({
              file: z.string().describe('A path from the provided file list or caller list.'),
              start_line: z.number().int().nullable(),
              end_line: z.number().int().nullable(),
            }),
          )
          .describe('Files (and optional line range) the risk is about.'),
      }),
    )
    .describe('Risk areas, most severe first.'),
  review_focus: z
    .array(
      z.object({
        file: z.string().describe('A path from the provided file list or caller list.'),
        line: z.number().int().nullable(),
        reason: z.string().describe('Why the reviewer should read this first.'),
      }),
    )
    .describe('Where to start reading, in the order to read.'),
});
export type BriefResult = z.infer<typeof BriefResult>;

/** Schema name sent to the provider (`json_schema.name` / mock fixtures key). */
export const BRIEF_SCHEMA_NAME = 'PrBrief';

/** Per-file facts. There is deliberately no field for diff hunk text. */
export interface BriefFileFact {
  path: string;
  role: SmartDiffRole;
  additions: number;
  deletions: number;
  /** Added/modified line ranges on the new side, `[start, end]` inclusive. */
  ranges: [number, number][];
  has_patch: boolean;
}
