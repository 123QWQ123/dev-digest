/* Results of one multi-agent run: header, Columns / Tabs switch, disagreements and the run-trace drawer. */
"use client";

import React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, Skeleton, Tabs } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { RunTraceDrawer } from "@/components/run-trace/RunTraceDrawer";
import { formatCost } from "@/components/run-cost/helpers";
import { ApiError } from "@/lib/api-error";
import { useMultiRun } from "@/lib/hooks/multi-agent";
import { s as page } from "../styles";
import { ColumnsView } from "./_components/ColumnsView";
import { TabsView } from "./_components/TabsView";
import { DisagreementsBlock } from "./_components/DisagreementsBlock";
import { formatSeconds } from "./helpers";
import { s } from "./styles";

type ViewMode = "columns" | "tabs";

export function MultiRunView({ runId }: { runId: string }) {
  const t = useTranslations("multiAgent.run");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: run, isLoading, error, refetch } = useMultiRun(runId);
  const [view, setView] = React.useState<ViewMode>("columns");

  const traceRunId = searchParams.get("trace");
  const setTrace = (id: string | null) => router.replace(id ? `${pathname}?trace=${encodeURIComponent(id)}` : pathname);

  const crumb = [{ label: t("title") }];
  const shell = (children: React.ReactNode) => (
    <AppShell crumb={crumb}>
      <div style={page.page}>{children}</div>
    </AppShell>
  );

  if (isLoading) {
    return shell(
      <div style={s.skeletons}>
        {[0, 1, 2].map((i) => <Skeleton key={i} height={240} />)}
      </div>,
    );
  }
  if (error instanceof ApiError && error.status === 404) {
    return shell(
      <EmptyState
        icon="Users"
        title={t("notFoundTitle")}
        body={t("notFoundBody")}
        cta={t("notFoundCta")}
        onCta={() => router.push("/multi-agent-review")}
      />,
    );
  }
  if (error || !run) return shell(<ErrorState title={t("loadError")} onRetry={() => refetch()} />);

  const running = run.columns.some((c) => c.status === "running");
  const traceColumn = run.columns.find((c) => c.run_id === traceRunId);
  const meta = running
    ? t("metaRunning", { count: run.agent_count })
    : t("meta", {
        count: run.agent_count,
        seconds: formatSeconds(run.total_duration_ms),
        cost: formatCost(run.total_cost_usd),
      });

  return shell(
    <>
      <div style={s.header}>
        <div style={s.headerText}>
          <h1 style={page.h1}>{t("title")}</h1>
          <p style={page.subtitle}>{t("subtitle")}</p>
          <p style={s.prLine}>{t("pr", { number: run.pr_number, title: run.pr_title })}</p>
          <p style={s.meta}>{meta}</p>
        </div>
        <Button kind="secondary" icon="Plus" onClick={() => router.push("/multi-agent-review?new=1")}>
          {t("startNew")}
        </Button>
      </div>
      <Tabs
        tabs={[
          { key: "columns", label: t("viewColumns") },
          { key: "tabs", label: t("viewTabs") },
        ]}
        value={view}
        onChange={(k) => setView(k as ViewMode)}
        pad="0"
      />
      {view === "columns" ? (
        <ColumnsView columns={run.columns} onViewTrace={setTrace} />
      ) : (
        <TabsView columns={run.columns} prId={run.pr_id} onViewTrace={setTrace} />
      )}
      <DisagreementsBlock groups={run.groups} columns={run.columns} />
      {traceColumn && (
        <RunTraceDrawer
          runId={traceColumn.run_id}
          agentName={traceColumn.agent_name}
          prNumber={run.pr_number}
          findings={traceColumn.findings}
          running={traceColumn.status === "running"}
          onClose={() => setTrace(null)}
        />
      )}
    </>,
  );
}
