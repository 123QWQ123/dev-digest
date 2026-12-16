import type { AgentColumn } from "@devdigest/shared";

/** Milliseconds as seconds with one decimal ("8.2"); "—" when unknown. */
export function formatSeconds(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return (ms / 1000).toFixed(1);
}

/** Status text of a column (never colour-only). */
export const STATUS_KEY: Record<AgentColumn["status"], "statusRunning" | "statusDone" | "statusFailed" | "statusCancelled"> = {
  running: "statusRunning",
  done: "statusDone",
  failed: "statusFailed",
  cancelled: "statusCancelled",
};
