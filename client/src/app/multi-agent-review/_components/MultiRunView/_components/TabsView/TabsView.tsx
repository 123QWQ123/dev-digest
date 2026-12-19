/* Tabs view: one tab per agent; the selected agent's summary, stats and full finding cards. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Tabs } from "@devdigest/ui";
import type { AgentColumn } from "@devdigest/shared";
import { FindingCard } from "@/components/findings/FindingCard";
import { formatCost } from "@/components/run-cost/helpers";
import { useFindingAction, useLearnFinding } from "@/lib/hooks/reviews";
import { formatColumnTokens, formatSeconds } from "@/app/multi-agent-review/_components/MultiRunView/helpers";
import { s } from "./styles";

interface TabsViewProps {
  columns: AgentColumn[];
  prId: string;
  onViewTrace: (runId: string) => void;
}

export function TabsView({ columns, prId, onViewTrace }: TabsViewProps) {
  const t = useTranslations("multiAgent.tabs");
  const [selected, setSelected] = React.useState<string | null>(null);
  const action = useFindingAction();
  const learn = useLearnFinding();

  const column = columns.find((c) => c.run_id === selected) ?? columns[0];
  if (!column) return null;

  return (
    <div>
      <Tabs
        tabs={columns.map((c) => ({
          key: c.run_id,
          label: c.score != null ? `${c.agent_name} · ${c.score}` : c.agent_name,
        }))}
        value={column.run_id}
        onChange={setSelected}
        pad="0"
      />
      <div style={s.body}>
        <div style={s.meta}>
          <span>
            {t("stats", {
              seconds: formatSeconds(column.duration_ms),
              tokens: formatColumnTokens(column.tokens_in, column.tokens_out),
              cost: formatCost(column.cost_usd),
            })}
          </span>
          <Button kind="ghost" size="sm" icon="Eye" onClick={() => onViewTrace(column.run_id)}>
            {t("viewTrace")}
          </Button>
        </div>
        {column.error && <p style={s.error}>{column.error}</p>}
        <p style={s.summary}>{column.summary ?? t("noSummary")}</p>
        {column.findings.length === 0 ? (
          <p style={s.muted}>{t("noFindings")}</p>
        ) : (
          <div style={s.list}>
            {column.findings.map((f) => (
              <FindingCard
                key={f.id}
                f={f}
                learn={{
                  onLearn: () => learn.mutate(f.id),
                  learned: !!f.learned_memory_id || (learn.isSuccess && learn.variables === f.id),
                  pending: learn.isPending && learn.variables === f.id,
                  error: learn.isError && learn.variables === f.id,
                }}
                pending={action.isPending}
                onAction={(act, reply) => action.mutate({ findingId: f.id, action: act, reply, prId })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
