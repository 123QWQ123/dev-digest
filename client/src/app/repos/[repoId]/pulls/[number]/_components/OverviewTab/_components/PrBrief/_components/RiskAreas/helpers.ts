import type { BriefRisk } from "@devdigest/shared";
import { MAX_RISKS, SEVERITY_ORDER } from "./constants";

/** Severity high → low, model order within a severity (stable sort), at most MAX_RISKS. */
export function sortRisks(risks: BriefRisk[]): BriefRisk[] {
  return risks
    .map((risk, index) => ({ risk, index }))
    .sort((a, b) => SEVERITY_ORDER[a.risk.severity] - SEVERITY_ORDER[b.risk.severity] || a.index - b.index)
    .slice(0, MAX_RISKS)
    .map(({ risk }) => risk);
}
