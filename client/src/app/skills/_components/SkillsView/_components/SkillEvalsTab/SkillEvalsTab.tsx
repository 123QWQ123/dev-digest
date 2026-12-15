/* Skill Evals tab (SPEC-07): the skill's cases (Run / Edit / Delete per row), host agent choice, "Run all evals",
   metrics of the latest done run and run history. Runs are background jobs on the server; the hooks poll while one
   runs (S7/AC-16). */
"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { ApiError } from "@/lib/api-error";
import { useSkillEvalCases, useSkillEvalDashboard, useStartSkillEvalRun } from "@/lib/hooks/evals";
import { CaseList } from "@/components/evals/CaseList";
import { DatasetWarning } from "@/components/evals/DatasetWarning";
import { MetricCards } from "@/components/evals/MetricCards";
import { RunHistoryTable } from "@/components/evals/RunHistoryTable";
import { TRIAL_OPTIONS } from "@/components/evals/constants";
import { s } from "./styles";

export function SkillEvalsTab({ skillId }: { skillId: string }) {
  const t = useTranslations("eval.skillEvals");
  const router = useRouter();
  const cases = useSkillEvalCases(skillId);
  const dashboard = useSkillEvalDashboard(skillId);
  const start = useStartSkillEvalRun(skillId);
  const [trials, setTrials] = React.useState("1");
  // Local only, never persisted (S7 non-goal): the default rule of S7/AC-19 applies on every visit.
  const [chosenHost, setChosenHost] = React.useState<string | null>(null);

  if (cases.isLoading || dashboard.isLoading) return <Skeleton height={160} />;
  if (cases.isError || dashboard.isError || !cases.data || !dashboard.data) {
    return (
      <ErrorState
        title={t("loadError")}
        onRetry={() => {
          void cases.refetch();
          void dashboard.refetch();
        }}
      />
    );
  }

  const { hosts, runs, latest, deltas, dataset_warning, default_host_agent_id } = dashboard.data;
  // Derived: a stale choice (host deleted meanwhile) falls back to the default.
  const hostId =
    hosts.find((h) => h.id === chosenHost)?.id ?? hosts.find((h) => h.id === default_host_agent_id)?.id ?? hosts[0]?.id;
  const selectedHost = hosts.find((h) => h.id === hostId);
  const running = runs.some((r) => r.status === "running") || start.isPending;
  const failedReason = runs[0]?.status === "failed" ? (runs[0].error ?? t("failedNoReason")) : null;
  const startError = start.error instanceof ApiError ? start.error.message : start.error ? t("startError") : null;
  const newCase = `/skills/${skillId}/cases/new`;

  return (
    <div style={s.wrap} data-testid="skill-evals">
      <MetricCards latest={latest} deltas={deltas} />

      <div style={s.controls}>
        <label style={s.field}>
          {t("hostLabel")}
          <select
            style={s.select}
            value={hostId ?? ""}
            title={selectedHost?.name}
            onChange={(e) => setChosenHost(e.target.value)}
            disabled={running || hosts.length === 0}
          >
            {hosts.map((h) => (
              <option key={h.id} value={h.id} title={h.name}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
        <label style={s.field}>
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
          disabled={running || !hostId}
          loading={running}
          onClick={() => hostId && start.mutate({ trials: Number(trials), host_agent_id: hostId })}
        >
          {running ? t("running") : t("runAll")}
        </Button>
        {/* Always mounted so changes are announced. */}
        <span role="status" style={s.status}>
          {running ? t("runningStatus") : null}
        </span>
      </div>
      <div style={s.status}>{hosts.length === 0 ? t("noHosts") : t("hostHint")}</div>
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
          {cases.data.length > 0 && (
            <Link href={newCase} style={s.link}>
              {t("newCase")}
            </Link>
          )}
        </div>
        {cases.data.length === 0 ? (
          <EmptyState
            icon="Target"
            title={t("emptyTitle")}
            body={t("emptyBody")}
            cta={t("newCase")}
            onCta={() => router.push(newCase)}
          />
        ) : (
          <CaseList cases={cases.data} hostAgentId={hostId} />
        )}
      </section>

      <section>
        <h3 style={s.heading}>{t("historyHeading")}</h3>
        <DatasetWarning warning={dataset_warning} />
        {runs.length === 0 ? <div style={s.status}>{t("noRuns")}</div> : <RunHistoryTable runs={runs} variant="skill" />}
      </section>
    </div>
  );
}
