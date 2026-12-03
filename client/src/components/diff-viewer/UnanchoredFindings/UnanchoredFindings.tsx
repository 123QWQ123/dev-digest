/* UnanchoredFindings — footer block for review findings whose line is not part of
   this file's patch (nothing is silently dropped). Hidden by the comments toggle. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import { FindingCard } from "@/components/findings/FindingCard";
import { cs } from "../comments";
import type { DiffFindingsApi } from "../findings";

export function UnanchoredFindings({
  findings,
  api,
}: {
  findings: FindingRecord[];
  api: DiffFindingsApi;
}) {
  const t = useTranslations("prReview");
  if (findings.length === 0) return null;
  return (
    <div style={cs.outdatedWrap}>
      <span style={cs.outdatedTitle}>
        {t("smartDiff.unanchoredFindings", { count: findings.length })}
      </span>
      {findings.map((f) => (
        <FindingCard
          key={f.id}
          f={f}
          defaultExpanded
          pending={api.pending}
          onAction={(action) => api.onAction(f.id, action)}
          repoFullName={api.repoFullName}
          headSha={api.headSha}
        />
      ))}
    </div>
  );
}
