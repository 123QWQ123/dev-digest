import type { AgentColumn } from "@devdigest/shared";
import { formatTokensCompact } from "@/components/run-cost/helpers";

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
