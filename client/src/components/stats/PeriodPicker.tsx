"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { StatsPeriod } from "@devdigest/shared";
import { STATS_PERIODS } from "./period";
import { s } from "./styles";

export function PeriodPicker({ value, onChange }: { value: StatsPeriod; onChange: (next: StatsPeriod) => void }) {
  const t = useTranslations("stats.period");
  return (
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
  );
}
