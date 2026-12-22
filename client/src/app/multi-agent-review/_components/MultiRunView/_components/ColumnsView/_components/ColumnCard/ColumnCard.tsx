/* One agent's column: header (name, time/cost, score, status), live log while running, findings, footer. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, CircularScore, SeverityBadge, type Severity } from "@devdigest/ui";
import type { AgentColumn } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost/helpers";
import { TruncatedText } from "@/app/multi-agent-review/_components/TruncatedText";
import { STATUS_KEY, formatColumnTokens, formatSeconds } from "@/app/multi-agent-review/_components/MultiRunView/helpers";
import { ColumnLiveLog } from "../ColumnLiveLog";
import { s } from "./styles";

interface ColumnCardProps {
  column: AgentColumn;
  onViewTrace: (runId: string) => void;
}

export function ColumnCard({ column, onViewTrace }: ColumnCardProps) {
  const t = useTranslations("multiAgent.columns");
  const failed = column.status === "failed" || column.status === "cancelled";
  return (
    <article style={s.card} aria-label={column.agent_name}>
      <div style={s.head}>
        <div style={s.headText}>
          <span style={s.name}>{column.agent_name}</span>
          <span style={s.stats}>
            {t("seconds", {
              seconds: formatSeconds(column.duration_ms),
              tokens: formatColumnTokens(column.tokens_in, column.tokens_out),
              cost: formatCost(column.cost_usd),
            })}
          </span>
        </div>
        {column.score != null ? <CircularScore score={column.score} size={36} /> : <span style={s.noScore}>—</span>}
        <Badge>{t(STATUS_KEY[column.status])}</Badge>
      </div>
      {column.status === "running" && <ColumnLiveLog runId={column.run_id} agentName={column.agent_name} />}
      {failed && column.error && <p style={s.error}>{column.error}</p>}
      <div style={s.rows}>
        {column.findings.length === 0 && column.status !== "running" && <p style={s.empty}>{t("noFindings")}</p>}
        {column.findings.map((f) => (
          <div key={f.id} style={s.row}>
            <div style={s.rowTop}>
              <SeverityBadge severity={f.severity as Severity} compact />
              <TruncatedText text={f.title} />
            </div>
            <span style={s.rowLoc}>
              <TruncatedText text={`${f.file}:${f.start_line}`} mono />
            </span>
          </div>
        ))}
      </div>
      <div style={s.footer}>
        <Button kind="ghost" size="sm" icon="Eye" onClick={() => onViewTrace(column.run_id)}>
          {t("viewTrace")}
        </Button>
        <span style={s.count}>{t("findingsCount", { count: column.findings.length })}</span>
      </div>
    </article>
  );
}
