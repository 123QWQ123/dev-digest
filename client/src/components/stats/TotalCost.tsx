"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { formatCost } from "@/components/run-cost";
import { s } from "./styles";

/** Known cost of the period, with the number of runs it leaves out. */
export function TotalCost({ cost, runsWithoutCost }: { cost: number | null; runsWithoutCost: number }) {
  const t = useTranslations("stats");
  return (
    <span>
      <span>{formatCost(cost)}</span>
      {runsWithoutCost > 0 && <span style={s.blockNote}>{t("runsWithoutCost", { count: runsWithoutCost })}</span>}
    </span>
  );
}
