/* /evals — every agent's latest eval metrics, recent runs and "Run all agents" (SPEC-06 AC-17, 18, 32). */
"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { ApiError } from "@/lib/api-error";
import { useEvalOverview, useRunAllEvals } from "@/lib/hooks/evals";
import { EVAL_NA, formatCounter, formatRatio } from "@/lib/eval-format";
import { s } from "./styles";

export function EvalOverview() {
  const t = useTranslations("eval.overview");
  const tr = useTranslations("eval.runHistory");
  const tp = useTranslations("eval.page");
  const overview = useEvalOverview();
  const runAll = useRunAllEvals();
  const crumb = [{ label: tp("crumbSkillsLab") }, { label: t("title") }];

  const running = !!overview.data?.recent_runs.some((r) => r.status === "running") || runAll.isPending;
  const runError = runAll.error instanceof ApiError ? runAll.error.message : runAll.error ? t("runAllError") : null;

  let body;
  if (overview.isLoading) {
    body = <Skeleton height={200} />;
  } else if (overview.isError || !overview.data) {
    body = <ErrorState title={t("loadError")} onRetry={() => void overview.refetch()} />;
  } else if (overview.data.agents.length === 0) {
    body = <EmptyState icon="Cpu" title={t("emptyTitle")} body={t("emptyBody")} />;
  } else {
    const { agents, skills, recent_runs } = overview.data;
    body = (
      <>
        <section>
          <h2 style={s.heading}>{t("agentsHeading")}</h2>
          <div style={s.scroll}>
            <table style={s.table}>
              <thead>
                <tr>
                  {(["agent", "model", "lastRun", "recall", "precision", "citation"] as const).map((c) => (
                    <th key={c} scope="col" style={s.th}>
                      {t(`columns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.agent_id}>
                    <td style={s.td}>
                      <Link href={`/evals/${a.agent_id}`} aria-label={t("open", { name: a.agent_name })}>
                        {a.agent_name}
                      </Link>
                    </td>
                    <td style={s.td}>{a.model}</td>
                    <td style={s.td}>
                      {a.latest
                        ? t("lastRun", {
                            version: a.latest.agent_version ?? EVAL_NA,
                            date: new Date(a.latest.started_at).toLocaleDateString(),
                            passed: formatCounter(a.latest.metrics?.traces_passed),
                            total: a.latest.metrics?.traces_total ?? EVAL_NA,
                          })
                        : t("neverRun")}
                    </td>
                    <td style={s.td}>{formatRatio(a.latest?.metrics?.recall)}</td>
                    <td style={s.td}>{formatRatio(a.latest?.metrics?.precision)}</td>
                    <td style={s.td}>{formatRatio(a.latest?.metrics?.grounding_pass_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <h2 style={s.heading}>{t("skillsHeading")}</h2>
          {skills.length === 0 ? (
            <div style={s.status}>{t("noSkills")}</div>
          ) : (
            <div style={s.scroll}>
              <table style={s.table}>
                <thead>
                  <tr>
                    {(["skill", "recall", "precision", "citation", "passed"] as const).map((c) => (
                      <th key={c} scope="col" style={s.th}>
                        {t(`columns.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {skills.map((k) => (
                    <tr key={k.skill_id}>
                      <td style={s.td}>
                        <Link
                          href={`/skills/${k.skill_id}?tab=evals`}
                          aria-label={t("openSkill", { name: k.skill_name })}
                          title={k.skill_name}
                        >
                          {k.skill_name}
                        </Link>
                      </td>
                      <td style={s.td}>{formatRatio(k.latest?.metrics?.recall)}</td>
                      <td style={s.td}>{formatRatio(k.latest?.metrics?.precision)}</td>
                      <td style={s.td}>{formatRatio(k.latest?.metrics?.grounding_pass_rate)}</td>
                      <td style={s.td}>
                        {k.latest?.metrics
                          ? `${formatCounter(k.latest.metrics.traces_passed)}/${k.latest.metrics.traces_total}`
                          : EVAL_NA}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section>
          <h2 style={s.heading}>{t("recentHeading")}</h2>
          {recent_runs.length === 0 ? (
            <div style={s.status}>{t("noRecent")}</div>
          ) : (
            <div style={s.scroll}>
              <table style={s.table}>
                <thead>
                  <tr>
                    {(["agent", "started", "prompt", "recall", "precision", "status"] as const).map((c) => (
                      <th key={c} scope="col" style={s.th}>
                        {t(`columns.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recent_runs.map((r) => (
                    <tr key={r.id}>
                      <td style={s.td}>{r.agent_name ?? EVAL_NA}</td>
                      <td style={s.td}>{new Date(r.started_at).toLocaleString()}</td>
                      <td style={s.td}>{r.agent_version == null ? EVAL_NA : `v${r.agent_version}`}</td>
                      <td style={s.td}>{formatRatio(r.metrics?.recall)}</td>
                      <td style={s.td}>{formatRatio(r.metrics?.precision)}</td>
                      <td style={s.td}>{tr(`status.${r.status}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </>
    );
  }

  return (
    <AppShell crumb={crumb}>
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h1 style={s.h1}>{t("title")}</h1>
            <p style={s.subtitle}>{t("subtitle")}</p>
          </div>
          <div style={s.right}>
            {/* Always mounted so changes are announced. */}
            <span role="status" style={s.status}>
              {running ? t("runningStatus") : null}
            </span>
            <Button kind="primary" icon="Play" disabled={running} loading={running} onClick={() => runAll.mutate()}>
              {running ? t("running") : t("runAll")}
            </Button>
          </div>
        </div>
        {runError && (
          <div role="alert" style={s.error}>
            {runError}
          </div>
        )}
        {runAll.data && (
          <div style={s.result}>
            <span>{t("startedSummary", { count: runAll.data.started.length })}</span>
            {runAll.data.skipped.length > 0 && (
              <span>{t("skippedSummary", { names: runAll.data.skipped.map((x) => x.agent_name).join(", ") })}</span>
            )}
          </div>
        )}
        {body}
      </div>
    </AppShell>
  );
}
