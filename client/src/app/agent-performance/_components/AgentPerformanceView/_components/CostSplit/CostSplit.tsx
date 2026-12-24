import React from "react";
import { useTranslations } from "next-intl";
import type { PerfCostSegment } from "@devdigest/shared";
import { statStyles } from "@/components/stats";
import { CostPanel } from "./_components/CostPanel";

export function CostSplit({ byAgent, byModel }: { byAgent: PerfCostSegment[]; byModel: PerfCostSegment[] }) {
  const t = useTranslations("agentPerformance");
  return (
    <div style={statStyles.panels}>
      <CostPanel title={t("cost.byAgent")} icon="Cpu" parts={byAgent} unnamed={t("deletedAgents")} />
      <CostPanel title={t("cost.byModel")} icon="Sparkles" parts={byModel} unnamed={t("cost.unknownModel")} />
    </div>
  );
}
