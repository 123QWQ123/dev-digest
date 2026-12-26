"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { formatPercent, toPercent } from "./helpers";
import { s } from "./styles";

/** Below this many decided findings a rate is labelled "small sample" (SPEC-10 D3). */
const SMALL_SAMPLE_BELOW = 5;

export function AcceptRate({
  rate,
  accepted,
  dismissed,
}: {
  rate: number | null;
  accepted: number;
  dismissed: number;
}) {
  const t = useTranslations("stats");
  const decided = accepted + dismissed;
  if (decided === 0 || decided >= SMALL_SAMPLE_BELOW) return <>{formatPercent(rate)}</>;
  return (
    <span>
      <span>{t("rateWithCounts", { percent: toPercent(rate) ?? 0, accepted, total: decided })}</span>{" "}
      <span style={s.note}>{t("smallSample")}</span>
    </span>
  );
}
