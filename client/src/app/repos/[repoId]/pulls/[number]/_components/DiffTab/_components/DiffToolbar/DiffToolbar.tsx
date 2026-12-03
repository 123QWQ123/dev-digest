/* DiffToolbar — Files changed header: title, Smart/Original order toggle, summary,
   "review not run yet" caption and the shared Show/Hide comments button. Presentational. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SectionLabel, Button } from "@devdigest/ui";
import { ts } from "./styles";

export type DiffOrder = "smart" | "original";

export function DiffToolbar({
  filesCount,
  order,
  onOrderChange,
  summary,
  reviewRan,
  toggle,
}: {
  filesCount: number;
  order: DiffOrder;
  onOrderChange: (order: DiffOrder) => void;
  summary: { files: number; additions: number; deletions: number };
  reviewRan: boolean;
  /** null → nothing to show or hide. */
  toggle: { shown: boolean; count: number; onToggle: () => void } | null;
}) {
  const t = useTranslations("prReview");
  return (
    <SectionLabel
      icon="Code"
      right={
        <span style={ts.right}>
          {!reviewRan && (
            <span style={ts.muted}>{t("smartDiff.noReviewYet")}</span>
          )}
          <span className="tnum" style={ts.muted}>
            {t("smartDiff.summary", summary)}
          </span>
          <span role="group" aria-label={t("smartDiff.orderLabel")} style={ts.orderGroup}>
            {(["smart", "original"] as const).map((o) => (
              <Button
                key={o}
                kind={order === o ? "secondary" : "ghost"}
                size="sm"
                active={order === o}
                aria-pressed={order === o}
                onClick={() => onOrderChange(o)}
              >
                {t(o === "smart" ? "smartDiff.smartOrder" : "smartDiff.originalOrder")}
              </Button>
            ))}
          </span>
          {toggle && (
            <Button
              kind="ghost"
              size="sm"
              icon={toggle.shown ? "EyeOff" : "Eye"}
              onClick={toggle.onToggle}
            >
              {t(toggle.shown ? "smartDiff.hideComments" : "smartDiff.showComments", {
                count: toggle.count,
              })}
            </Button>
          )}
        </span>
      }
    >
      {t("smartDiff.filesChanged", { count: filesCount })}
    </SectionLabel>
  );
}
