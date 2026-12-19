import type { FindingGroup } from "@devdigest/shared";

/** True when the agents that actually ran took different stances; `run_failed` takes are ignored. */
export function isConflict(group: FindingGroup): boolean {
  const stances = new Set(group.takes.filter((t) => t.take !== "run_failed").map((t) => t.take));
  return stances.size > 1;
}
