/* Donut — ring chart with a legend, on Recharts. */
import React from "react";
import { PieChart, Pie, Cell } from "recharts";

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

/** Size limits of the centre text, the width of one mono digit in em, and the air left in the hole. */
const CENTER_MAX_PX = 20;
const CENTER_MIN_PX = 8;
const MONO_CHAR_EM = 0.6;
const CENTER_PADDING_PX = 8;

/** The largest size at which `text` still fits across a hole of `hole` px, but never an unreadable one. */
function centerFontSize(text: string, hole: number): number {
  const fitting = Math.floor((hole - CENTER_PADDING_PX) / (text.length * MONO_CHAR_EM));
  return Math.max(CENTER_MIN_PX, Math.min(CENTER_MAX_PX, fitting));
}

export function Donut({
  segments,
  size = 130,
  stroke = 22,
  valuePrefix = "$",
  formatValue,
  center,
}: {
  segments: DonutSegment[];
  size?: number;
  stroke?: number;
  valuePrefix?: string;
  /** Overrides the default `${valuePrefix}${value.toFixed(2)}` legend value (e.g. plain counts). */
  formatValue?: (value: number) => string;
  /** Ready text over the hole, e.g. a total. The ring does not add up anything itself. */
  center?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
      <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
        {/* The drawing repeats the legend, so screen readers skip it; nothing in it takes focus. */}
        <div aria-hidden="true">
          <PieChart width={size} height={size}>
            <Pie
              data={segments}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={(size - stroke) / 2 - stroke / 2}
              outerRadius={(size - stroke) / 2 + stroke / 2}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
              rootTabIndex={-1}
              stroke="none"
            >
              {segments.map((s, i) => (
                <Cell key={i} fill={s.color} />
              ))}
            </Pie>
          </PieChart>
        </div>
        {center !== undefined && (
          <span
            className="mono tnum"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              fontSize: centerFontSize(center, size - 2 * stroke),
              fontWeight: 700,
              pointerEvents: "none",
            }}
          >
            {center}
          </span>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
        {segments.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: s.color }} />
            <span
              title={s.label}
              style={{
                color: "var(--text-secondary)",
                flex: 1,
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {s.label}
            </span>
            <span className="mono tnum" style={{ color: "var(--text-primary)", fontWeight: 600 }}>
              {formatValue ? formatValue(s.value) : `${valuePrefix}${s.value.toFixed(2)}`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
