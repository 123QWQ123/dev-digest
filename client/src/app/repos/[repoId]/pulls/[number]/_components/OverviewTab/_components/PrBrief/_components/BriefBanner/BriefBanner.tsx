/* BriefBanner — the top card of the PR Brief: verdict of the newest review (when there is one),
   the model's summary, Regenerate, score ring and the brief's cost / tokens. Built on the shared
   VerdictBanner; every string it passes in comes from `brief.json`. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Icon } from "@devdigest/ui";
import type { PrBriefRecord, ReviewRecord } from "@devdigest/shared";
import { VerdictBanner, countBlockers } from "@/app/repos/[repoId]/pulls/[number]/_components/VerdictBanner";
import { formatCost, formatTokensCompact } from "@/components/run-cost";
import { isStale, shortSha } from "../../helpers";
import { SourceInfo } from "./SourceInfo";
import { s } from "./styles";

const VERDICT_KEY = {
  request_changes: "requestChanges",
  approve: "approve",
  comment: "comment",
} as const;

export function BriefBanner({
  brief,
  review,
  currentHeadSha,
  generating,
  onRegenerate,
}: {
  brief: PrBriefRecord;
  /** The newest single review of the PR; null = none finished. */
  review: ReviewRecord | null;
  currentHeadSha: string | null;
  generating: boolean;
  onRegenerate: () => void;
}) {
  const t = useTranslations("brief");
  const verdict = review?.verdict ?? null;
  const findingsCount = review?.findings.length ?? 0;
  const blockers = review ? countBlockers(review.findings) : 0;
  const stale = isStale(brief, currentHeadSha);

  return (
    <div style={s.wrap}>
      <VerdictBanner
        verdict={verdict}
        summary={brief.summary}
        score={review?.score ?? null}
        findingsCount={findingsCount}
        blockers={blockers}
        labels={{
          verdict: verdict ? t(`verdict.${VERDICT_KEY[verdict]}`) : undefined,
          findings: t("findingsChip", { findings: findingsCount, blockers }),
          blockers: "",
          prScore: t("prScore"),
        }}
        info={
          review && (
            <SourceInfo
              label={t("verdictSourceLabel")}
              text={t("verdictSource", { agent: review.agent_name ?? "—" })}
            />
          )
        }
        actions={
          <Button
            kind="ghost"
            size="sm"
            icon="RefreshCw"
            loading={generating}
            disabled={generating}
            aria-label={t("regenerate")}
            title={t("regenerate")}
            onClick={onRegenerate}
          />
        }
        footer={
          <span style={s.usage}>
            {t("usage", {
              cost: formatCost(brief.cost_usd),
              tokensIn: formatTokensCompact(brief.tokens_in),
              tokensOut: formatTokensCompact(brief.tokens_out),
            })}
          </span>
        }
      />
      {(stale || brief.intent_stale) && (
        <div style={s.notes}>
          {stale && (
            <span style={s.note}>
              <Icon.AlertTriangle size={13} />
              {t("stale", { sha: shortSha(brief.head_sha) })}
            </span>
          )}
          {brief.intent_stale && (
            <span style={s.note}>
              <Icon.AlertTriangle size={13} />
              {t("intentStale")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
