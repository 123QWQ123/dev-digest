"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { ReviewRecord } from "@devdigest/shared";
import { usePrBrief, useGenerateBrief } from "@/lib/hooks/brief";
import { BlastRadiusCard } from "./_components/BlastRadiusCard";
import { IntentCard } from "./_components/IntentCard";
import { BriefNote, PrBrief, ReviewFocusCard, RiskAreas, briefView, type OpenFileTarget } from "./_components/PrBrief";
import { s } from "./styles";

interface OverviewTabProps {
  prId: string | null;
  repoId: string;
  repoFullName: string | null;
  headSha: string;
  /** The PR's current head SHA (polled list row) — a brief built for another one is stale. */
  currentHeadSha: string | null;
  /** The newest single review (verdict source of the brief banner); null = none. */
  newestReview: ReviewRecord | null;
  /** Paths of the PR's changed files — brief references outside it are blast-radius files. */
  changedFiles: ReadonlySet<string>;
  /** Open Files changed at a file/line. */
  onOpenFile: (target: OpenFileTarget) => void;
}

/* The raw PR description is intentionally not shown: it is an intent source
   (see the card's chips) and the full text is one click away via "View on GitHub".
   PR BRIEF (banner) on top, then two columns: Intent (+ Risk areas) | Blast radius (stack on
   narrow screens), then the full-width Review focus card. Without a brief the Intent and Blast
   cards render unchanged below the brief section. */
export function OverviewTab({
  prId,
  repoId,
  repoFullName,
  headSha,
  currentHeadSha,
  newestReview,
  changedFiles,
  onOpenFile,
}: OverviewTabProps) {
  const t = useTranslations("brief");
  const query = usePrBrief(prId);
  const generation = useGenerateBrief(prId, repoId);
  const view = briefView(query, generation);
  const { brief } = view;

  return (
    <div style={s.stack}>
      <PrBrief
        view={view}
        review={newestReview}
        currentHeadSha={currentHeadSha}
        onGenerate={generation.generate}
        onRetryLoad={() => void query.refetch()}
      />
      <div style={s.grid}>
        <IntentCard prId={prId}>
          {brief && (
            <>
              {brief.missing_inputs.includes("intent") && <BriefNote>{t("intentMissing")}</BriefNote>}
              <RiskAreas risks={brief.risks.risks} changedFiles={changedFiles} onOpenFile={onOpenFile} />
            </>
          )}
        </IntentCard>
        <BlastRadiusCard prId={prId} repoId={repoId} repoFullName={repoFullName} headSha={headSha}>
          {brief?.missing_inputs.includes("blast") && <BriefNote>{t("blastMissing")}</BriefNote>}
        </BlastRadiusCard>
      </div>
      {brief && <ReviewFocusCard items={brief.review_focus} changedFiles={changedFiles} onOpenFile={onOpenFile} />}
    </div>
  );
}
