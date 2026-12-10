/* VerdictBanner — ported from findings.jsx.
   request_changes / approve / comment + summary + finding/blocker counts + score.
   Reused by the PR Brief banner: `verdict` may be null (summary only), `actions` / `info` /
   `footer` are slots and `labels` overrides the default `prReview` strings. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, Badge, CircularScore } from "@devdigest/ui";
import type { Verdict } from "@devdigest/shared";
import { VERDICT_META } from "./constants";
import { s } from "./styles";

/** Already-translated strings; any missing one falls back to the `prReview` namespace. */
export interface VerdictBannerLabels {
  verdict?: string;
  findings?: string;
  blockers?: string;
  prScore?: string;
}

export function VerdictBanner({
  verdict,
  summary,
  score,
  findingsCount,
  blockers,
  agentName,
  actions,
  info,
  footer,
  labels,
}: {
  verdict: Verdict | null;
  summary: string | null;
  score: number | null;
  findingsCount: number;
  blockers: number;
  agentName?: string | null;
  /** Top-right corner (e.g. a Regenerate button). */
  actions?: React.ReactNode;
  /** Next to the findings chip (e.g. an info icon). */
  info?: React.ReactNode;
  /** Under the score column. */
  footer?: React.ReactNode;
  labels?: VerdictBannerLabels;
}) {
  const t = useTranslations("prReview");
  const m = verdict ? (VERDICT_META[verdict] ?? VERDICT_META.comment) : null;
  const VIcon = m ? Icon[m.icon] : null;
  const verdictLabel = labels?.verdict ?? (m ? t(`verdict.${m.labelKey}`) : "");
  const findingsLabel = labels?.findings ?? t("verdict.findingsCount", { count: findingsCount });
  const blockersLabel = labels?.blockers ?? (blockers > 0 ? t("verdict.blockers", { count: blockers }) : "");
  const scoreLabel = labels?.prScore ?? t("verdict.prScore");
  return (
    <div style={s.wrap}>
      {m && VIcon && (
        <div style={s.iconBox(m.bg, m.c)}>
          <VIcon size={22} />
        </div>
      )}
      <div style={s.main}>
        {m && (
          <div style={s.titleRow}>
            <span style={s.label(m.c)}>{verdictLabel}</span>
            <Badge color="var(--text-secondary)">
              {findingsLabel}
              {blockersLabel}
            </Badge>
            {info}
            {agentName && (
              <Badge color="var(--accent-text)" bg="var(--accent-bg)" icon="Cpu">
                {agentName}
              </Badge>
            )}
          </div>
        )}
        {summary && <p style={m ? s.summary : s.summaryOnly}>{summary}</p>}
      </div>
      {(actions || (m && score != null) || footer) && (
        <div style={s.side}>
          {actions && <div style={s.actions}>{actions}</div>}
          {m && score != null && (
            <div style={s.scoreCol}>
              <CircularScore score={score} size={52} stroke={5} />
              <span style={s.scoreLabel}>{scoreLabel}</span>
            </div>
          )}
          {footer && <div style={s.footer}>{footer}</div>}
        </div>
      )}
    </div>
  );
}
