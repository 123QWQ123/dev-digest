import type { AgentColumn } from "@devdigest/shared";
import { formatTokensCompact } from "@/components/run-cost/helpers";
import type { FindingLearn } from "@/components/findings/FindingCard";

/** Milliseconds as seconds with one decimal ("8.2"); "—" when unknown. */
export function formatSeconds(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return (ms / 1000).toFixed(1);
}

/** An agent run's total tokens (in + out), compact ("8.2K"); "—" when neither side is known. */
export function formatColumnTokens(tokensIn: number | null, tokensOut: number | null): string {
  if (tokensIn == null && tokensOut == null) return "—";
  return formatTokensCompact((tokensIn ?? 0) + (tokensOut ?? 0));
}

/** Status text of a column (never colour-only). */
export const STATUS_KEY: Record<AgentColumn["status"], "statusRunning" | "statusDone" | "statusFailed" | "statusCancelled"> = {
  running: "statusRunning",
  done: "statusDone",
  failed: "statusFailed",
  cancelled: "statusCancelled",
};

/** The Learn mutation fields learnStateFor reads (TanStack Query; `variables` = the finding id last sent). */
export interface LearnMutationState {
  isSuccess: boolean;
  isPending: boolean;
  isError: boolean;
  variables?: string;
}

/** A card's Learn state: learned if the server says so or the last Learn for this finding succeeded;
 *  pending / error only when the last Learn was for this finding. */
export function learnStateFor(
  finding: { id: string; learned_memory_id: string | null },
  m: LearnMutationState,
): Omit<FindingLearn, "onLearn"> {
  const mine = m.variables === finding.id;
  return {
    learned: finding.learned_memory_id != null || (mine && m.isSuccess),
    pending: mine && m.isPending,
    error: mine && m.isError,
  };
}
