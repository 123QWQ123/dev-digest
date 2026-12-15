/* MetricCards — latest done run: recall, precision, citation accuracy (= grounding pass rate), traces passed.
   Deltas vs the previous done run come from the server and are spelled out (sign + "pts"), not colour-only (AC-28). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { EvalMetricDeltas, EvalRunSummary } from "@devdigest/shared";
import { StatTile, statStyles } from "@/components/stats";
import { EVAL_NA, formatCounter, formatDeltaPoints, formatRatio } from "@/lib/eval-format";

export function MetricCards({ latest, deltas }: { latest: EvalRunSummary | null; deltas: EvalMetricDeltas | null }) {
  const t = useTranslations("eval.evalsTab");
  const m = latest?.metrics ?? null;
  const delta = (d: number | null | undefined) => ({
    hint: t("delta", { value: formatDeltaPoints(d) }),
    // Visible text (sign + "pts"), so the change never relies on colour or a tooltip.
    adornment: <span className="tnum">{formatDeltaPoints(d)}</span>,
  });
  return (
    <div style={statStyles.tiles} data-testid="eval-metric-cards">
      <StatTile label={t("recall")} value={formatRatio(m?.recall)} {...delta(deltas?.recall)} />
      <StatTile label={t("precision")} value={formatRatio(m?.precision)} {...delta(deltas?.precision)} />
      <StatTile
        label={t("citation")}
        value={formatRatio(m?.grounding_pass_rate)}
        {...delta(deltas?.grounding_pass_rate)}
      />
      <StatTile
        label={t("traces")}
        value={m ? `${formatCounter(m.traces_passed)}/${m.traces_total}` : EVAL_NA}
        hint={m ? t("unlabeled", { count: formatCounter(m.unlabeled) }) : undefined}
      />
    </div>
  );
}
