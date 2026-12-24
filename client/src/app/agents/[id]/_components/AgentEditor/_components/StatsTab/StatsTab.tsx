/* Agent Stats tab — completed runs of the chosen period (SPEC-10): runs, accept rate, cost,
   duration, skills, findings over time and by category, score trend and the run history. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { ErrorState, Skeleton } from "@devdigest/ui";
import { PeriodPicker, SyncCiButton, periodOfDays, statStyles, useStatsPeriod } from "@/components/stats";
import { useAgentRunHistory, useAgentStats } from "@/lib/hooks/agents";
import { RunHistory } from "./_components/RunHistory";
import { StatsPanels } from "./_components/StatsPanels";
import { StatsTiles } from "./_components/StatsTiles";
import { s } from "./styles";

export function StatsTab({ agentId }: { agentId: string }) {
  const t = useTranslations("agents.stats");
  const { period, setPeriod } = useStatsPeriod();
  const { data, isError, refetch } = useAgentStats(agentId, period);
  // While another period loads, `data` is still the previous one: intervals and history follow it.
  const shownPeriod = data ? periodOfDays(data.period_days) : period;
  const history = useAgentRunHistory(agentId, shownPeriod);

  // A failed refetch keeps the numbers on screen: the error view is only for having none.
  let body;
  if (data) {
    body = (
      <>
        <StatsTiles data={data} />
        <StatsPanels data={data} period={shownPeriod} />
        <div style={s.history}>
          <RunHistory history={history} />
        </div>
        <p style={statStyles.footnote}>{t("footnote", { days: data.period_days })}</p>
      </>
    );
  } else if (isError) {
    body = <ErrorState title={t("loadError")} onRetry={() => void refetch()} />;
  } else {
    body = (
      <div style={s.loading} aria-busy="true" data-testid="agent-stats-loading">
        <Skeleton height={92} />
        <Skeleton height={200} />
      </div>
    );
  }

  return (
    <div style={s.wrap} data-testid="agent-stats">
      <div style={s.header}>
        <PeriodPicker
          value={period}
          onChange={setPeriod}
          range={data && { start: data.period_start, days: data.period_days }}
        />
        <SyncCiButton />
      </div>
      {body}
    </div>
  );
}
