/* Agent Evals tab (SPEC-06): metrics of the latest done run, run control, case list, run history.
   Runs are background jobs on the server; the hooks poll while one is running (AC-17). */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { ApiError } from "@/lib/api-error";
import { useEvalCases, useEvalDashboard, useEvalRuns, useStartEvalRun } from "@/lib/hooks/evals";
import { RunHistoryTable } from "@/components/evals/RunHistoryTable";
import { MetricCards } from "@/components/evals/MetricCards";
import { CaseList } from "@/components/evals/CaseList";
import { TRIAL_OPTIONS } from "@/components/evals/constants";
import { hasRunning } from "@/components/evals/case-helpers";
import { s } from "./styles";

export function EvalsTab({ agentId }: { agentId: string }) {
  const t = useTranslations("eval.evalsTab");
  const cases = useEvalCases(agentId);
  const runs = useEvalRuns(agentId);
  const dashboard = useEvalDashboard(agentId);
  const start = useStartEvalRun(agentId);
  const [trials, setTrials] = React.useState("1");

  if (cases.isLoading || runs.isLoading) return <Skeleton height={160} />;
  if (cases.isError || runs.isError || !cases.data || !runs.data) {
    return (
      <ErrorState
        title={t("loadError")}
        onRetry={() => {
          void cases.refetch();
          void runs.refetch();
        }}
      />
    );
  }

  const running = hasRunning(runs.data) || start.isPending;
  const latestRun = runs.data[0];
  const failedReason = latestRun?.status === "failed" ? (latestRun.error ?? t("failedNoReason")) : null;
  const startError = start.error instanceof ApiError ? start.error.message : start.error ? t("startError") : null;

  return (
    <div style={s.wrap} data-testid="agent-evals">
      <MetricCards latest={dashboard.data?.latest ?? null} deltas={dashboard.data?.deltas ?? null} />

      <div style={s.controls}>
        <label style={s.trials}>
          {t("trials")}
          <select style={s.select} value={trials} onChange={(e) => setTrials(e.target.value)} disabled={running}>
            {TRIAL_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <Button
          kind="primary"
          icon="Play"
          disabled={running}
          loading={running}
          onClick={() => start.mutate({ trials: Number(trials) })}
        >
          {running ? t("running") : t("runAll")}
        </Button>
        {/* Always mounted so changes are announced. */}
        <span role="status" style={s.status}>
          {running ? t("runningStatus") : null}
        </span>
      </div>
      {startError && (
        <div role="alert" style={s.error}>
          {startError}
        </div>
      )}
      {failedReason && (
        <div role="alert" style={s.error}>
          {t("failedRun", { reason: failedReason })}
        </div>
      )}

      <section>
        <div style={s.headingRow}>
          <h3 style={s.heading}>{t("casesHeading")}</h3>
          <Link href={`/evals/${agentId}/cases/new`} style={s.link}>
            {t("newCase")}
          </Link>
        </div>
        {cases.data.length === 0 ? (
          <EmptyState icon="Target" title={t("emptyTitle")} body={t("emptyBody")} />
        ) : (
          <CaseList cases={cases.data} />
        )}
      </section>

      <section>
        <div style={s.headingRow}>
          <h3 style={s.heading}>{t("historyHeading")}</h3>
          <Link href={`/evals/${agentId}`} style={s.link}>
            {t("viewDashboard")}
          </Link>
        </div>
        {runs.data.length === 0 ? <div style={s.status}>{t("noRuns")}</div> : <RunHistoryTable runs={runs.data} />}
      </section>
    </div>
  );
}
