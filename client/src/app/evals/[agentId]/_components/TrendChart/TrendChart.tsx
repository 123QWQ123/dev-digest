/* TrendChart — recall / precision / citation per done run (SPEC-06 AC-33..35).
   The tooltip opens on hover (recharts) AND on keyboard focus of the point list; the table below is the
   always-present text alternative of the chart. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { EvalDatasetWarning, EvalTrendPoint } from "@devdigest/shared";
import { DatasetWarning } from "@/components/evals/DatasetWarning";
import { POINT_FIELD_KEYS, byOldest, pointValues, toChartRows } from "./helpers";
import { s } from "./styles";

function PointDetails({ point }: { point: EvalTrendPoint }) {
  const t = useTranslations("eval.trend");
  const values = pointValues(point);
  return (
    <dl style={s.tooltip}>
      {POINT_FIELD_KEYS.map((key, i) => (
        <React.Fragment key={key}>
          <dt style={s.dt}>{t(key)}</dt>
          <dd style={s.dd}>{values[i]}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

/** One source for the lines and the legend, so their colours and dashes can't drift apart. */
const SERIES = [
  { key: "recall", color: "var(--accent, #6e56cf)", dash: undefined },
  { key: "precision", color: "var(--ok, #30a46c)", dash: "5 3" },
  { key: "citation", color: "var(--warn, #f5a524)", dash: "2 3" },
] as const;

function Legend() {
  const t = useTranslations("eval.trend");
  return (
    <ul style={s.legend} aria-label={t("legendLabel")}>
      {SERIES.map(({ key, color, dash }) => (
        <li key={key} style={s.legendItem}>
          <svg width={22} height={8} aria-hidden="true">
            <line x1={0} y1={4} x2={22} y2={4} stroke={color} strokeWidth={2} strokeDasharray={dash} />
          </svg>
          {t(key)}
        </li>
      ))}
    </ul>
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
      <Legend />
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
            {SERIES.map(({ key, color, dash }) => (
              <Line key={key} type="monotone" dataKey={key} name={t(key)} stroke={color} strokeDasharray={dash} dot isAnimationActive={false} />
            ))}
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
              {POINT_FIELD_KEYS.map((key) => (
                <th key={key} scope="col" style={s.th}>
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.run_id}>
                {pointValues(p).map((value, i) => (
                  <td key={POINT_FIELD_KEYS[i]} style={s.td}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
