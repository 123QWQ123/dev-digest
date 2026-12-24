import React from "react";
import { useTranslations } from "next-intl";
import { CircularScore } from "@devdigest/ui";
import type { AgentStats } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { AcceptRate, StatTile, TotalCost, formatLatency, statStyles, toPercent } from "@/components/stats";

export function StatsTiles({ data }: { data: AgentStats }) {
  const t = useTranslations("agents.stats");
  const accept = toPercent(data.accept_rate);
  const days = data.period_days;
  return (
    <div style={statStyles.tiles}>
      <StatTile label={t("runs", { days })} value={data.runs} hint={t("runsHint", { days })} />
      <StatTile
        label={t("acceptRate")}
        value={<AcceptRate rate={data.accept_rate} accepted={data.accepted} dismissed={data.dismissed} />}
        adornment={accept == null ? undefined : <CircularScore score={accept} size={30} stroke={3} />}
        hint={t("acceptHint", { accepted: data.accepted, dismissed: data.dismissed, pending: data.pending })}
      />
      <StatTile label={t("avgCost")} value={formatCost(data.avg_cost_usd)} />
      <StatTile label={t("avgDuration")} value={formatLatency(data.avg_latency_ms)} />
      <StatTile
        label={t("totalCost")}
        value={<TotalCost cost={data.total_cost_usd} runsWithoutCost={data.runs_without_cost} />}
      />
    </div>
  );
}
