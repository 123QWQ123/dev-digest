"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { StatsPeriod } from "@devdigest/shared";
import { formatRangeStart } from "./helpers";
import { STATS_PERIODS, periodOfDays } from "./period";
import { s } from "./styles";

/**
 * The period choice and, once numbers are loaded, the range they cover. `range` describes the numbers
 * on screen (`start` ISO, `days` as served), which can lag behind `value` while the next period loads.
 */
export function PeriodPicker({
  value,
  onChange,
  range,
}: {
  value: StatsPeriod;
  onChange: (next: StatsPeriod) => void;
  range?: { start: string; days: number };
}) {
  const t = useTranslations("stats.period");
  const shown = range && { start: range.start, period: periodOfDays(range.days) };
  return (
    <div style={s.periodRow}>
      <div role="group" aria-label={t("label")} style={s.periods}>
        {STATS_PERIODS.map((p) => (
          <Button
            key={p}
            size="sm"
            kind={p === value ? "secondary" : "tertiary"}
            aria-pressed={p === value}
            onClick={() => onChange(p)}
          >
            {t(p)}
          </Button>
        ))}
      </div>
      {shown && (
        <span style={s.note}>
          {t("range", { period: t(shown.period), start: formatRangeStart(shown.start, shown.period) })}
        </span>
      )}
    </div>
  );
}
