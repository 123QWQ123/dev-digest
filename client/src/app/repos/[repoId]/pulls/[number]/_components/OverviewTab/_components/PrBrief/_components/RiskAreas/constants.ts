import type { IconName } from "@devdigest/ui";
import type { RiskSeverity } from "@devdigest/shared";

/** At most this many risks are shown (the server caps too; this is the defensive copy). */
export const MAX_RISKS = 8;

/** high → medium → low. */
export const SEVERITY_ORDER: Record<RiskSeverity, number> = { high: 0, medium: 1, low: 2 };

/** Own severity meta — `SeverityBadge` is for finding severities (CRITICAL/WARNING/…), not risks. */
export const RISK_SEVERITY_META: Record<RiskSeverity, { color: string }> = {
  high: { color: "var(--crit)" },
  medium: { color: "var(--warn)" },
  low: { color: "var(--info)" },
};

/** Icon by risk kind; any other kind falls back to the warning triangle. */
export const RISK_KIND_ICON: Record<string, IconName> = {
  security: "Shield",
  dependency: "Boxes",
  performance: "Zap",
};
export const RISK_FALLBACK_ICON: IconName = "AlertTriangle";
