/* /agent-performance — every agent of the workspace compared over one period (SPEC-10 AC-8 – AC-14, AC-22 – AC-27). */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { PeriodPicker, SyncCiButton, periodOfDays, useStatsPeriod } from "@/components/stats";
import { useAgentPerformance } from "@/lib/hooks/agents";
import { useActiveRepo } from "@/lib/repo-context";
import { AgentTable } from "./_components/AgentTable";
import { CostSplit } from "./_components/CostSplit";
import { SummaryCards } from "./_components/SummaryCards";
import { agentColors } from "./helpers";
import { s } from "./styles";

export function AgentPerformanceView() {
  const t = useTranslations("agentPerformance");
  const { period, setPeriod } = useStatsPeriod();
  const { data, isError, refetch } = useAgentPerformance(period);
  const { repoId } = useActiveRepo();

  // A failed refetch keeps the numbers on screen: the error view is only for having none.
  let body;
  if (data && data.summary.runs === 0) {
    body = (
      <EmptyState
        icon="Activity"
        title={t("empty.title")}
        body={
          <Link href={repoId ? `/repos/${repoId}/pulls` : "/"} style={s.link}>
            {t("empty.link")}
          </Link>
        }
      />
    );
  } else if (data) {
    const colors = agentColors(data.cost_by_agent);
    body = (
      <>
        {/* The cards describe the answer on screen; the table links open the chosen period. */}
        <SummaryCards summary={data.summary} period={periodOfDays(data.period_days)} colors={colors} />
        <AgentTable agents={data.agents} deleted={data.deleted_agents} period={period} colors={colors} />
        <CostSplit
          total={data.summary.total_cost_usd}
          byAgent={data.cost_by_agent}
          byModel={data.cost_by_model}
        />
      </>
    );
  } else if (isError) {
    body = <ErrorState title={t("loadError")} onRetry={() => void refetch()} />;
  } else {
    body = (
      <div style={s.loading} aria-busy="true" data-testid="agent-performance-loading">
        <Skeleton height={92} />
        <Skeleton height={200} />
      </div>
    );
  }

  return (
    <AppShell crumb={[{ label: t("title") }]}>
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h1 style={s.h1}>{t("title")}</h1>
            <p style={s.subtitle}>{t("subtitle")}</p>
          </div>
          <div style={s.controls}>
            <PeriodPicker
              value={period}
              onChange={setPeriod}
              range={data && { start: data.period_start, days: data.period_days }}
            />
            <SyncCiButton />
          </div>
        </div>
        {body}
      </div>
    </AppShell>
  );
}
