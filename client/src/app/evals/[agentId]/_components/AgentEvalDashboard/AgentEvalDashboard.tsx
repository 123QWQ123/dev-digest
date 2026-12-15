/* /evals/:agentId — trend, drop banner, dataset warning, run history with Compare (SPEC-06 AC-33..36). */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { useEvalDashboard } from "@/lib/hooks/evals";
import { TrendChart } from "../TrendChart";
import { RunHistoryTable } from "@/components/evals/RunHistoryTable";
import { CompareDialog } from "../CompareDialog";
import { s } from "./styles";

export function AgentEvalDashboard({ agentId }: { agentId: string }) {
  const t = useTranslations("eval.agentDashboard");
  const tp = useTranslations("eval.page");
  const dashboard = useEvalDashboard(agentId);
  const [pair, setPair] = React.useState<{ older: string; newer: string } | null>(null);
  const data = dashboard.data;
  const crumb = [
    { label: tp("crumbSkillsLab") },
    { label: t("crumb"), href: "/evals" },
    { label: data?.agent_name ?? "…" },
  ];

  let body;
  if (dashboard.isLoading) {
    body = <Skeleton height={240} />;
  } else if (dashboard.isError || !data) {
    body = <ErrorState title={t("loadError")} onRetry={() => void dashboard.refetch()} />;
  } else {
    body = (
      <>
        {data.drops.length > 0 && (
          <div role="alert" style={s.banner}>
            {data.drops.map((d) => (
              <div key={d.metric}>
                {t("drop", { metric: t(`metrics.${d.metric}`), points: Math.round(d.points * 10) / 10 })}
              </div>
            ))}
          </div>
        )}
        <section>
          <h2 style={s.heading}>{t("trendHeading")}</h2>
          {data.trend.length === 0 ? (
            <EmptyState icon="Target" title={t("emptyTitle")} body={t("emptyBody")} />
          ) : (
            <TrendChart trend={data.trend} warning={data.dataset_warning} />
          )}
        </section>
        <section>
          <h2 style={s.heading}>{t("historyHeading")}</h2>
          <RunHistoryTable runs={data.runs} onCompare={(older, newer) => setPair({ older, newer })} />
        </section>
      </>
    );
  }

  return (
    <AppShell crumb={crumb}>
      {pair && <CompareDialog olderId={pair.older} newerId={pair.newer} onClose={() => setPair(null)} />}
      <div style={s.page}>
        <div style={s.header}>
          <h1 style={s.h1}>{t("title", { name: data?.agent_name ?? "…" })}</h1>
          <Link href={`/agents/${agentId}?tab=evals`} style={s.link}>
            {t("openAgent")}
          </Link>
        </div>
        {body}
      </div>
    </AppShell>
  );
}
