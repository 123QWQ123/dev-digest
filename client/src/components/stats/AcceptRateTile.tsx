"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { CircularScore } from "@devdigest/ui";
import { AcceptRate } from "./AcceptRate";
import { StatTile } from "./StatTile";
import { toPercent } from "./helpers";

/** The accept rate card of the page and both Stats tabs: rate, ring and how many findings it is based on. */
export function AcceptRateTile({
  label,
  rate,
  accepted,
  dismissed,
  hint,
}: {
  label: string;
  rate: number | null;
  accepted: number;
  dismissed: number;
  hint?: string;
}) {
  const t = useTranslations("stats");
  const percent = toPercent(rate);
  return (
    <StatTile
      label={label}
      value={<AcceptRate rate={rate} accepted={accepted} dismissed={dismissed} />}
      adornment={
        percent == null ? undefined : (
          // The ring and its number repeat the value below, so screen readers skip them.
          <div aria-hidden="true">
            <CircularScore score={percent} size={30} stroke={3} />
          </div>
        )
      }
      hint={hint}
      note={t("basedOn", { count: accepted + dismissed })}
    />
  );
}
