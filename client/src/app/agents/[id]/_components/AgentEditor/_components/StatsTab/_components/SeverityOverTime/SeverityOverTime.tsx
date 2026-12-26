import React from "react";
import { useTranslations } from "next-intl";
import type { AgentStats, StatsPeriod } from "@devdigest/shared";
import { StatPanel, formatIntervalBorder } from "@/components/stats";
import { SEVERITY_ROWS } from "../../constants";
import { s as tab } from "../../styles";
import { bucketTotal } from "./helpers";
import { s } from "./styles";

/** Stacked bars per interval, with the same numbers in a visible table. */
export function SeverityOverTime({ buckets, period }: { buckets: AgentStats["severity_buckets"]; period: StatsPeriod }) {
  const t = useTranslations("agents.stats");
  const total = buckets.reduce((sum, b) => sum + bucketTotal(b), 0);
  const max = Math.max(1, ...buckets.map(bucketTotal));
  const range = (from: string, to: string) =>
    t("intervalRange", { from: formatIntervalBorder(from, period), to: formatIntervalBorder(to, period) });

  return (
    <StatPanel title={t("bySeverity", { total })} icon="AlertTriangle">
      {total === 0 ? (
        <div style={tab.sub}>{t("noSeverity")}</div>
      ) : (
        <>
          <div aria-hidden="true" style={s.chart}>
            {buckets.map((b) => (
              <div key={b.from} style={s.column}>
                {SEVERITY_ROWS.map((r) => (
                  <div key={r.key} style={s.segment(r.color, b[r.key] / max)} />
                ))}
              </div>
            ))}
          </div>
          <div aria-hidden="true" style={s.legend}>
            {SEVERITY_ROWS.map((r) => (
              <span key={r.key} style={s.legendItem}>
                <span style={s.swatch(r.color)} />
                {t(`severity.${r.key}`)}
              </span>
            ))}
          </div>
          <div style={s.scroll}>
            <table style={s.table} aria-label={t("severityCaption")}>
              <thead>
                <tr>
                  <th scope="col" style={s.rowHead}>
                    {t("interval")}
                  </th>
                  {SEVERITY_ROWS.map((r) => (
                    <th key={r.key} scope="col" style={s.th}>
                      {t(`severity.${r.key}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {buckets.map((b) => (
                  <tr key={b.from}>
                    <th scope="row" style={s.rowHead}>
                      {range(b.from, b.to)}
                    </th>
                    {SEVERITY_ROWS.map((r) => (
                      <td key={r.key} className="tnum" style={s.td}>
                        {b[r.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </StatPanel>
  );
}
