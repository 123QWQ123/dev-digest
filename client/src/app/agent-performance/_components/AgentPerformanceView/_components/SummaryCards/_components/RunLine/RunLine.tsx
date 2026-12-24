import React from "react";
import { useTranslations } from "next-intl";
import { Sparkline } from "@devdigest/ui";
import type { AgentPerf, StatsPeriod } from "@devdigest/shared";
import { formatIntervalBorder } from "@/app/agent-performance/_components/AgentPerformanceView/helpers";
import { s } from "../../styles";

/** Runs per interval as a small line, with the same numbers as text for screen readers. */
export function RunLine({ points, period }: { points: AgentPerf["summary"]["runs_over_time"]; period: StatsPeriod }) {
  const t = useTranslations("agentPerformance.summary");
  return (
    <div style={s.line}>
      <div aria-hidden="true">
        <Sparkline data={points.map((p) => p.runs)} w={140} h={28} />
      </div>
      <ul aria-label={t("runsOverTime")} style={s.visuallyHidden}>
        {points.map((p) => (
          <li key={p.from}>
            {t("interval", {
              from: formatIntervalBorder(p.from, period),
              to: formatIntervalBorder(p.to, period),
              count: p.runs,
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}
