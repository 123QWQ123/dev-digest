import React from "react";
import { useTranslations } from "next-intl";
import type { AgentPerf, StatsPeriod } from "@devdigest/shared";
import { AcceptRate, StatTile, TotalCost, statStyles } from "@/components/stats";
import { formatCostDelta } from "../../helpers";
import { RunLine } from "./_components/RunLine";
import { s } from "./styles";

export function SummaryCards({ summary, period }: { summary: AgentPerf["summary"]; period: StatsPeriod }) {
  const t = useTranslations("agentPerformance.summary");
  const tp = useTranslations("stats.period");
  return (
    <div style={statStyles.tiles}>
      <div role="group" aria-label={t("totalRuns")}>
        <StatTile
          label={t("totalRuns")}
          value={summary.runs}
          note={summary.runs > 1 ? <RunLine points={summary.runs_over_time} period={period} /> : undefined}
        />
      </div>
      <div role="group" aria-label={t("totalCost")}>
        <StatTile
          label={t("totalCost")}
          value={<TotalCost cost={summary.total_cost_usd} runsWithoutCost={summary.runs_without_cost} />}
          note={
            summary.cost_delta_usd == null ? undefined : (
              <span style={s.note}>
                <span className="tnum">{formatCostDelta(summary.cost_delta_usd)}</span>{" "}
                {t("vsPrevious", { period: tp(period) })}
              </span>
            )
          }
        />
      </div>
      <div role="group" aria-label={t("acceptRate")}>
        <StatTile
          label={t("acceptRate")}
          value={
            <AcceptRate rate={summary.avg_accept_rate} accepted={summary.accepted} dismissed={summary.dismissed} />
          }
        />
      </div>
      <div role="group" aria-label={t("mostActive")}>
        <StatTile
          label={t("mostActive")}
          value={
            <span style={s.agentName} title={summary.most_active_agent ?? undefined}>
              {summary.most_active_agent ?? "—"}
            </span>
          }
          note={
            summary.most_active_runs == null ? undefined : (
              <span style={s.note}>{t("runs", { count: summary.most_active_runs })}</span>
            )
          }
        />
      </div>
    </div>
  );
}
