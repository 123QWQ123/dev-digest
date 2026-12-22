/* FindingCard — ported from findings.jsx (createElement → TSX).
   Severity icon+label, category, file:line, confidence, markdown rationale +
   suggestion, accept/dismiss actions. Accept/dismiss reflect persisted
   timestamps. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  Icon,
  Badge,
  SeverityBadge,
  CategoryTag,
  MonoLink,
  ConfidenceNum,
  Button,
  Markdown,
  type Severity,
  type Category,
} from "@devdigest/ui";
import type { FindingRecord, FindingActionKind } from "@devdigest/shared";
import { SEV_COLOR, SEV_COLOR_FALLBACK } from "./constants";
import { lineLabel } from "./helpers";
import { TurnIntoEvalCase } from "./_components/TurnIntoEvalCase";
import { githubBlobUrl } from "@/lib/github-urls";
import { s } from "./styles";

/** Learn on a finding (finding → draft memory record); passed only where Learn is offered. */
export interface FindingLearn {
  onLearn: () => void;
  /** A memory record already exists for this finding: "Learned", disabled. */
  learned: boolean;
  pending: boolean;
  /** The last Learn failed: show the error, keep the button enabled. */
  error: boolean;
}

export function FindingCard({
  f,
  focused,
  defaultExpanded,
  onAction,
  pending,
  repoFullName,
  headSha,
  revealNonce,
  learn,
}: {
  f: FindingRecord;
  /** Set (and bumped on each request) when navigation targets this card:
   *  it expands and scrolls into view. */
  revealNonce?: number;
  focused?: boolean;
  defaultExpanded?: boolean;
  onAction?: (action: FindingActionKind, reply?: string) => void;
  pending?: boolean;
  repoFullName?: string | null;
  headSha?: string | null;
  /** Shows the "Learn" button; omitted = no Learn. */
  learn?: FindingLearn;
}) {
  const t = useTranslations("prReview");
  const [expanded, setExpanded] = React.useState(defaultExpanded ?? false);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (revealNonce == null) return;
    setExpanded(true);
    // Next frame: the expanded body is laid out, so "center" lands correctly.
    const id = requestAnimationFrame(() =>
      rootRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" }),
    );
    return () => cancelAnimationFrame(id);
  }, [revealNonce]);
  const sevColor = SEV_COLOR[f.severity] ?? SEV_COLOR_FALLBACK;
  const fileHref =
    repoFullName && headSha
      ? githubBlobUrl(repoFullName, headSha, f.file, f.start_line, f.end_line)
      : undefined;
  const accepted = !!f.accepted_at;
  const dismissed = !!f.dismissed_at;
  const muted = accepted || dismissed;

  return (
    <div ref={rootRef} data-finding-id={f.id} style={s.card(!!focused, sevColor, muted)}>
      <div onClick={() => setExpanded((e) => !e)} style={s.header}>
        <div style={s.badgeWrap}>
          <SeverityBadge severity={f.severity as Severity} compact />
        </div>
        <div style={s.headerMain}>
          <div style={s.titleRow}>
            <span style={s.title(muted, dismissed)}>{f.title}</span>
            <CategoryTag category={f.category as Category} />
            {f.scope === "out" && <Badge>{t("finding.outOfScope")}</Badge>}
            {accepted && <span style={s.acceptedTag}>{t("finding.accepted")}</span>}
            {dismissed && <span style={s.dismissedTag}>{t("finding.dismissed")}</span>}
          </div>
          <div style={s.metaRow}>
            <MonoLink href={fileHref}>
              {f.file}:{lineLabel(f)}
            </MonoLink>
            <ConfidenceNum value={f.confidence} />
          </div>
        </div>
        <Icon.ChevronDown size={16} style={s.chevron(expanded)} />
      </div>

      {expanded && (
        <div style={s.body}>
          <div style={s.prose}>
            <Markdown>{f.rationale}</Markdown>
          </div>
          {f.suggestion && (
            <div style={s.suggestionWrap}>
              <div style={s.suggestionLabel}>{t("finding.suggestedFix")}</div>
              <div style={s.prose}>
                <Markdown>{f.suggestion}</Markdown>
              </div>
            </div>
          )}

          <div style={s.actions}>
            <Button
              kind="secondary"
              size="sm"
              icon="Check"
              disabled={pending}
              active={accepted}
              onClick={() => onAction?.("accept")}
            >
              {t("finding.accept")}
            </Button>
            <Button
              kind="ghost"
              size="sm"
              icon="X"
              disabled={pending}
              active={dismissed}
              onClick={() => onAction?.("dismiss")}
            >
              {t("finding.dismiss")}
            </Button>
            {muted && <TurnIntoEvalCase findingId={f.id} />}
            {learn && (
              <Button
                kind="ghost"
                size="sm"
                icon={learn.learned ? "Check" : undefined}
                disabled={learn.learned || learn.pending}
                active={learn.learned}
                onClick={learn.onLearn}
              >
                {learn.learned ? t("finding.learned") : t("finding.learn")}
              </Button>
            )}
            {learn?.error && !learn.learned && (
              <span role="alert" style={s.learnError}>
                {t("finding.learnError")}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
