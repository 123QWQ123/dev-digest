/* LineFindings — the review-finding bits of a diff row: the right-aligned severity
   label (always visible) and the FindingCards under the row (hidden by the toggle). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SEV } from "@devdigest/ui";
import type { FindingRecord, Severity } from "@devdigest/shared";
import { FindingCard } from "@/components/findings/FindingCard";
import { SEV_LINE_LABEL_KEY } from "../constants";
import type { DiffFindingsApi } from "../findings";
import { fs } from "../styles";

export function LineSeverityLabel({ severity }: { severity: Severity }) {
  const t = useTranslations("prReview");
  const sev = SEV[severity];
  return (
    <span style={fs.sevLabel(sev.c)}>{t(`smartDiff.sevLabel.${SEV_LINE_LABEL_KEY[severity]}`)}</span>
  );
}

export function LineFindingCards({
  findings,
  api,
}: {
  findings: FindingRecord[];
  api: DiffFindingsApi;
}) {
  if (!api.showFindings || findings.length === 0) return null;
  return (
    <div style={fs.rail}>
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
