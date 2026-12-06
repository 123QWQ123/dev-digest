import type { BlastDegradedReason } from "@devdigest/shared";

/** Reasons for which a Resync can help (an index exists or can be built). `flag_off` and
    `repo_too_large` cannot be fixed by resyncing. */
export const RESYNCABLE_REASONS: readonly BlastDegradedReason[] = ["index_partial", "index_failed", "no_data"];

export type BlastView = "tree" | "graph";
