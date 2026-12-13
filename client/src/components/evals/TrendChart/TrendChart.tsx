/* TrendChart — recall / precision / citation per done run (SPEC-06 AC-33..35).
   The tooltip opens on hover (recharts) AND on keyboard focus of the point list; the table below is the
   always-present text alternative of the chart. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { EvalDatasetWarning, EvalTrendPoint } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { DatasetWarning } from "@/components/evals/DatasetWarning";
import { EVAL_NA, formatRatio } from "@/lib/eval-format";
import { byOldest, toChartRows } from "./helpers";
import { s } from "./styles";

function PointDetails({ point }: { point: EvalTrendPoint }) {
  const t = useTranslations("eval.trend");
  const rows: [string, string][] = [
    [t("fields.date"), new Date(point.started_at).toLocaleString()],
    [t("fields.model"), point.model ?? EVAL_NA],
    [t("fields.prompt"), point.agent_version == null ? EVAL_NA : `v${point.agent_version}`],
    [t("fields.dataset"), `v${point.dataset_version}`],
    [t("recall"), formatRatio(point.recall)],
    [t("precision"), formatRatio(point.precision)],
    [t("citation"), formatRatio(point.grounding_pass_rate)],
    [t("fields.cost"), formatCost(point.cost_usd)],
    [t("fields.trials"), String(point.trials)],
  ];
  return (
    <dl style={s.tooltip}>
      {rows.map(([k, v]) => (
        <React.Fragment key={k}>
          <dt style={s.dt}>{k}</dt>
          <dd style={s.dd}>{v}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

export function TrendChart({
  trend,
  warning,
}: {
  trend: readonly EvalTrendPoint[];
  warning: EvalDatasetWarning | null;
}) {
  const t = useTranslations("eval.trend");
  const points = React.useMemo(() => byOldest(trend), [trend]);
  const rows = React.useMemo(() => toChartRows(points), [points]);
  const [active, setActive] = React.useState<number | null>(null);
  const activePoint = active == null ? null : points[active];

  return (
    <div style={s.wrap}>
      <DatasetWarning warning={warning} />
      <div style={s.chart} role="img" aria-label={t("chartLabel")}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 10, right: 14, bottom: 4, left: -10 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="i" hide />
            <YAxis domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip
              content={({ active: on, payload }) => {
                const idx = on ? (payload?.[0]?.payload as { i: number } | undefined)?.i : undefined;
                return idx == null || !points[idx] ? null : <PointDetails point={points[idx]} />;
              }}
            />
            <Line type="monotone" dataKey="recall" name={t("recall")} stroke="var(--accent, #6e56cf)" dot isAnimationActive={false} />
            <Line type="monotone" dataKey="precision" name={t("precision")} stroke="var(--ok, #30a46c)" strokeDasharray="5 3" dot isAnimationActive={false} />
            <Line type="monotone" dataKey="citation" name={t("citation")} stroke="var(--warn, #f5a524)" strokeDasharray="2 3" dot isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <ul style={s.points} aria-label={t("pointsLabel")}>
        {points.map((p, i) => (
          <li key={p.run_id}>
            <button
              type="button"
              style={s.point(active === i)}
              onFocus={() => setActive(i)}
              onMouseEnter={() => setActive(i)}
              onBlur={() => setActive((cur) => (cur === i ? null : cur))}
            >
              {t("point", { date: new Date(p.started_at).toLocaleDateString() })}
            </button>
          </li>
        ))}
      </ul>
      <div role="status" aria-label={t("tooltipLabel")}>
        {activePoint && <PointDetails point={activePoint} />}
      </div>

      <div style={s.scroll}>
        <table style={s.table}>
          <caption className="sr-only">{t("caption")}</caption>
          <thead>
            <tr>
              {[t("fields.date"), t("fields.model"), t("fields.prompt"), t("fields.dataset"), t("recall"), t("precision"), t("citation"), t("fields.cost"), t("fields.trials")].map((h) => (
                <th key={h} scope="col" style={s.th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.run_id}>
                <td style={s.td}>{new Date(p.started_at).toLocaleString()}</td>
                <td style={s.td}>{p.model ?? EVAL_NA}</td>
                <td style={s.td}>{p.agent_version == null ? EVAL_NA : `v${p.agent_version}`}</td>
                <td style={s.td}>{`v${p.dataset_version}`}</td>
                <td style={s.td}>{formatRatio(p.recall)}</td>
                <td style={s.td}>{formatRatio(p.precision)}</td>
                <td style={s.td}>{formatRatio(p.grounding_pass_rate)}</td>
                <td style={s.td}>{formatCost(p.cost_usd)}</td>
                <td style={s.td}>{p.trials}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
