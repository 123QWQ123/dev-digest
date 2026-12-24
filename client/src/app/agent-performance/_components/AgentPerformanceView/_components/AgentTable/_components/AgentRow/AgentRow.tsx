import React from "react";
import Link from "next/link";
import { useNow, useFormatter, useTranslations } from "next-intl";
import type { DeletedAgentsPerf } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { AcceptRate, formatLatency } from "@/components/stats";
import { s } from "../../styles";

/** Without `href` the row is a plain sum (deleted agents): nothing to open. */
export function AgentRow({ name, href, stats }: { name: string; href?: string; stats: DeletedAgentsPerf }) {
  const t = useTranslations("agentPerformance.table");
  const format = useFormatter();
  const now = useNow();
  const lastRun = stats.last_run_at ? new Date(stats.last_run_at) : null;
  return (
    <tr>
      <th scope="row" style={s.name}>
        {href ? (
          <Link href={href} title={name} style={s.truncate}>
            {name}
          </Link>
        ) : (
          <span title={name} style={s.truncate}>
            {name}
          </span>
        )}
      </th>
      <td style={s.td}>{stats.runs}</td>
      <td style={s.td}>{formatCost(stats.avg_cost_usd)}</td>
      <td style={s.td}>{formatLatency(stats.avg_latency_ms)}</td>
      <td style={s.td}>
        <AcceptRate rate={stats.accept_rate} accepted={stats.accepted} dismissed={stats.dismissed} />
      </td>
      <td style={s.td} title={lastRun?.toLocaleString()}>
        {lastRun ? format.relativeTime(lastRun, now) : "—"}
      </td>
      <td style={s.td}>
        {href && (
          <Link href={href} aria-label={t("viewLabel", { name })} style={s.view}>
            {t("view")}
          </Link>
        )}
      </td>
    </tr>
  );
}
