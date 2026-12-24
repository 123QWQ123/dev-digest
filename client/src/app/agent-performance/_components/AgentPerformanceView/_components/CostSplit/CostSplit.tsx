import React from "react";
import { useTranslations } from "next-intl";
import type { PerfCostSegment } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { statStyles } from "@/components/stats";
import { CostPanel } from "./_components/CostPanel";

export function CostSplit({
  total,
  byAgent,
  byModel,
}: {
  /** Known cost of the period, as served: the centre of both rings. */
  total: number | null;
  byAgent: PerfCostSegment[];
  byModel: PerfCostSegment[];
}) {
  const t = useTranslations("agentPerformance");
  const center = formatCost(total);
  return (
    <div style={statStyles.panels}>
      <CostPanel title={t("cost.byAgent")} icon="Cpu" center={center} parts={byAgent} unnamed={t("deletedAgents")} />
      <CostPanel
        title={t("cost.byModel")}
        icon="Sparkles"
        center={center}
        parts={byModel}
        unnamed={t("cost.unknownModel")}
      />
    </div>
  );
}
