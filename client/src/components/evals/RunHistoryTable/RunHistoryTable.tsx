/* RunHistoryTable — eval run history, newest first (SPEC-06 AC-31, also used by the agent dashboard). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { EvalRunSummary } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { EVAL_NA, formatCounter, formatRatio } from "@/lib/eval-format";
import { s } from "./styles";

const COLUMNS = [
  "date",
  "prompt",
  "model",
  "dataset",
  "recall",
  "precision",
  "citation",
  "traces",
  "unlabeled",
  "trials",
  "cost",
  "status",
] as const;

const byNewest = (a: EvalRunSummary, b: EvalRunSummary) => Date.parse(b.started_at) - Date.parse(a.started_at);

export function RunHistoryTable({ runs }: { runs: readonly EvalRunSummary[] }) {
  const t = useTranslations("eval.runHistory");
  const rows = React.useMemo(() => [...runs].sort(byNewest), [runs]);
  return (
    <div style={s.scroll}>
      <table style={s.table}>
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c} scope="col" style={s.th}>
                {t(`columns.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td style={s.td}>{new Date(r.started_at).toLocaleString()}</td>
              <td style={s.td}>{r.agent_version == null ? EVAL_NA : `v${r.agent_version}`}</td>
              <td style={s.td}>{r.model ?? EVAL_NA}</td>
              <td style={s.td}>{`v${r.dataset_version}`}</td>
              <td style={s.td}>{formatRatio(r.metrics?.recall)}</td>
              <td style={s.td}>{formatRatio(r.metrics?.precision)}</td>
              <td style={s.td}>{formatRatio(r.metrics?.grounding_pass_rate)}</td>
              <td style={s.td}>
                {r.metrics ? `${formatCounter(r.metrics.traces_passed)}/${r.metrics.traces_total}` : EVAL_NA}
              </td>
              <td style={s.td}>{formatCounter(r.metrics?.unlabeled)}</td>
              <td style={s.td}>{r.trials}</td>
              <td style={s.td}>{formatCost(r.cost_usd)}</td>
              <td style={s.td}>
                {t(`status.${r.status}`)}
                {r.status === "failed" && r.error && <span style={s.reason}>{r.error}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
