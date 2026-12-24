import React from "react";
import { useTranslations } from "next-intl";
import { Sparkline } from "@devdigest/ui";
import type { AgentStats, StatsPeriod } from "@devdigest/shared";
import { CategoryDonut, StatPanel, statStyles, toPercent } from "@/components/stats";
import { s } from "../../styles";
import { SeverityOverTime } from "../SeverityOverTime";
import { TopSkills } from "../TopSkills";

export function StatsPanels({ data, period }: { data: AgentStats; period: StatsPeriod }) {
  const t = useTranslations("agents.stats");
  const findings = data.findings_by_category.reduce((sum, c) => sum + c.count, 0);
  return (
    <div style={statStyles.panels}>
      <SeverityOverTime buckets={data.severity_buckets} period={period} />
      <StatPanel title={t("byCategory")} icon="Tag">
        <CategoryDonut
          data={data.findings_by_category}
          empty={t("noFindings")}
          formatValue={(count) => t("countShare", { count, percent: toPercent(count / findings) ?? 0 })}
        />
        <div style={s.sub}>
          {t("perRun", { value: data.avg_findings_per_run == null ? "—" : data.avg_findings_per_run.toFixed(1) })}
        </div>
      </StatPanel>
      <TopSkills skills={data.top_skills} />
      <StatPanel title={t("scoreTrend", { count: data.trend.length })} icon="TrendingUp">
        {data.trend.length < 2 ? (
          <div style={s.sub}>{t("noTrend")}</div>
        ) : (
          <div style={s.trend}>
            <div aria-hidden="true">
              <Sparkline data={data.trend.map((p) => p.value)} w={260} h={56} />
            </div>
            {/* The same scores as text, in the order of the line, for screen readers. */}
            <ul aria-label={t("scoreList")} className="sr-only">
              {data.trend.map((p, i) => (
                <li key={i}>{t("scorePoint", { date: p.label, score: p.value })}</li>
              ))}
            </ul>
            <span style={s.sub}>
              {data.trend[0]!.label} → {data.trend[data.trend.length - 1]!.label}
            </span>
          </div>
        )}
      </StatPanel>
    </div>
  );
}
