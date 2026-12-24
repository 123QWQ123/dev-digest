"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { StatsPeriod } from "@devdigest/shared";
import { formatRangeStart } from "./helpers";
import { STATS_PERIODS } from "./period";
import { s } from "./styles";

/** The period choice and, once numbers are loaded, the range they cover (`start`, ISO). */
export function PeriodPicker({
  value,
  onChange,
  start,
}: {
  value: StatsPeriod;
  onChange: (next: StatsPeriod) => void;
  start?: string;
}) {
  const t = useTranslations("stats.period");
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
      {start && <span style={s.note}>{t("range", { period: t(value), start: formatRangeStart(start, value) })}</span>}
    </div>
  );
}
