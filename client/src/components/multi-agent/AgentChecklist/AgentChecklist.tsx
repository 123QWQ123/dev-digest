/* AgentChecklist — enabled agents with checkboxes, per-agent estimates, a parallel-fan-out total and the
   "Run multi-agent review" button. Used by the PR page picker and the Configure run screen. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Checkbox, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { formatCost } from "@/components/run-cost/helpers";
import { ApiError } from "@/lib/api-error";
import { useAgents } from "@/lib/hooks/agents";
import { useStartMultiRun } from "@/lib/hooks/multi-agent";
import { agentEstimate, totalEstimate } from "./helpers";
import { s } from "./styles";

interface AgentChecklistProps {
  /** PR to run on; null disables the whole checklist. */
  prId: string | null;
  onStarted: (multiRunId: string) => void;
}

export function AgentChecklist({ prId, onStarted }: AgentChecklistProps) {
  const t = useTranslations("multiAgent.checklist");
  const router = useRouter();
  const { data: agents, isLoading, isError, refetch } = useAgents();
  const start = useStartMultiRun();
  // Only the agents the user unchecked are stored: the selection (all enabled by default) is derived.
  const [unchecked, setUnchecked] = React.useState<ReadonlySet<string>>(new Set());

  if (isLoading) return <Skeleton height={96} />;
  if (isError || !agents) return <ErrorState title={t("loadError")} onRetry={() => refetch()} />;

  const enabled = agents.filter((a) => a.enabled);
  if (enabled.length === 0) {
    return (
      <EmptyState
        icon="Cpu"
        title={t("emptyTitle")}
        body={t("emptyBody")}
        cta={t("emptyCta")}
        onCta={() => router.push("/agents")}
      />
    );
  }

  const selected = enabled.filter((a) => !unchecked.has(a.id));
  const total = totalEstimate(selected);
  const canRun = prId !== null && selected.length > 0 && !start.isPending;

  const toggle = (id: string, checked: boolean) =>
    setUnchecked((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = () => {
    if (!prId || !canRun) return;
    start.mutate(
      { prId, agentIds: selected.map((a) => a.id) },
      {
        onSuccess: (res) => {
          if (res.multi_run_id) onStarted(res.multi_run_id);
        },
      },
    );
  };

  return (
    <div style={s.root}>
      {!prId && <p style={s.hint}>{t("selectPr")}</p>}
      <fieldset style={s.fieldset} disabled={!prId}>
        <legend style={s.legend}>{t("agentsLegend")}</legend>
        {enabled.map((agent) => {
          const estimate = agentEstimate(agent);
          return (
            <div key={agent.id} style={s.row}>
              <Checkbox
                checked={!unchecked.has(agent.id)}
                onChange={(checked) => toggle(agent.id, checked)}
                label={agent.name}
              />
              <span style={s.estimate}>
                {estimate
                  ? t("estimate", { seconds: estimate.seconds, cost: formatCost(estimate.cost) })
                  : t("noHistory")}
              </span>
            </div>
          );
        })}
      </fieldset>
      <p style={s.total} aria-live="polite">
        {total ? t("totalLabel", { seconds: total.seconds, cost: formatCost(total.cost) }) : t("noEstimate")}
      </p>
      <Button kind="primary" icon="Sparkles" onClick={run} disabled={!canRun} loading={start.isPending}>
        {start.isPending ? t("starting") : t("run", { count: selected.length })}
      </Button>
      {start.isError && (
        <p style={s.error} role="alert">
          {start.error instanceof ApiError ? start.error.message : t("startError")}
        </p>
      )}
    </div>
  );
}
