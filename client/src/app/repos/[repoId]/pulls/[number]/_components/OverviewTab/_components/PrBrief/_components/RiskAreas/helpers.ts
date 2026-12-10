import type { BriefRisk } from "@devdigest/shared";
import type { IconName } from "@devdigest/ui";
import { MAX_RISKS, RISK_FALLBACK_ICON, RISK_KIND_ICON, SEVERITY_ORDER } from "./constants";

/** Severity high → low, model order within a severity (stable sort), at most MAX_RISKS. */
export function sortRisks(risks: BriefRisk[]): BriefRisk[] {
  return risks
    .map((risk, index) => ({ risk, index }))
    .sort((a, b) => SEVERITY_ORDER[a.risk.severity] - SEVERITY_ORDER[b.risk.severity] || a.index - b.index)
    .slice(0, MAX_RISKS)
    .map(({ risk }) => risk);
}

/** Own-property lookup: a model-supplied kind like "constructor" must not hit Object.prototype. */
export function riskKindIcon(kind: string): IconName {
  return Object.hasOwn(RISK_KIND_ICON, kind) ? RISK_KIND_ICON[kind]! : RISK_FALLBACK_ICON;
}
