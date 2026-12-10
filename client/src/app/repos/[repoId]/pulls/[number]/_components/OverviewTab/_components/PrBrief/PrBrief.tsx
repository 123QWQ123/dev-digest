/* PrBrief — the "PR BRIEF" section header and its states: skeleton while loading / generating,
   load or generation error with Retry, the empty state with Generate, and the banner once a brief
   exists. The Intent / Blast radius cards and the Review focus card are composed by OverviewTab. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, SectionLabel } from "@devdigest/ui";
import type { ReviewRecord } from "@devdigest/shared";
import { isKeyMissing, type BriefView } from "./helpers";
import { BriefBanner } from "./_components/BriefBanner";
import { BriefError } from "./_components/BriefError";
import { BriefSkeleton } from "./_components/BriefSkeleton";
import { s } from "./styles";

export function PrBrief({
  view,
  review,
  currentHeadSha,
  onGenerate,
  onRetryLoad,
}: {
  view: BriefView;
  /** The newest single review of the PR (verdict source); null = none. */
  review: ReviewRecord | null;
  currentHeadSha: string | null;
  onGenerate: () => void;
  onRetryLoad: () => void;
}) {
  const t = useTranslations("brief");
  const { brief, generating } = view;
  return (
    <section aria-busy={generating}>
      <SectionLabel icon="FileText">{t("title")}</SectionLabel>
      <div style={s.stack}>
        {view.loadError && <BriefError onRetry={onRetryLoad} />}
        {view.generateError && <BriefError keyMissing={isKeyMissing(view.generateError)} onRetry={onGenerate} />}
        {brief && (
          <BriefBanner
            brief={brief}
            review={review}
            currentHeadSha={currentHeadSha}
            generating={generating}
            onRegenerate={onGenerate}
          />
        )}
        {view.showGenerate && (
          <div style={s.empty}>
            <span style={s.emptyTitle}>{t("unavailable")}</span>
            <span style={s.emptyHint}>{t("unavailableHint")}</span>
            <Button kind="primary" size="sm" icon="Sparkles" loading={generating} disabled={generating} onClick={onGenerate}>
              {t("generate")}
            </Button>
          </div>
        )}
        {view.showSkeleton && <BriefSkeleton />}
        {/* Always mounted so screen readers announce the text when it appears. */}
        <div role="status" style={s.live}>
          {generating ? t("generating") : null}
        </div>
      </div>
    </section>
  );
}
