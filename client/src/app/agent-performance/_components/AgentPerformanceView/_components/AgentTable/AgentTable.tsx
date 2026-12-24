import React from "react";
import { useTranslations } from "next-intl";
import type { AgentPerf, StatsPeriod } from "@devdigest/shared";
import { AgentRow } from "./_components/AgentRow";
import { COLUMNS } from "./constants";
import { s } from "./styles";

/** Rows keep the server's order (accept rate, then runs, then name); deleted agents come last. */
export function AgentTable({
  agents,
  deleted,
  period,
}: {
  agents: AgentPerf["agents"];
  deleted: AgentPerf["deleted_agents"];
  period: StatsPeriod;
}) {
  const t = useTranslations("agentPerformance");
  return (
    <div style={s.scroll}>
      <table style={s.table}>
        <caption style={s.caption}>{t("table.caption")}</caption>
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c} scope="col" style={s.th}>
                {t(`table.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {agents.map((a) => (
            <AgentRow
              key={a.agent_id}
              name={a.agent_name}
              href={`/agents/${a.agent_id}?tab=stats&period=${period}`}
              stats={a}
            />
          ))}
          {deleted && <AgentRow name={t("deletedAgents")} stats={deleted} />}
        </tbody>
      </table>
    </div>
  );
}
