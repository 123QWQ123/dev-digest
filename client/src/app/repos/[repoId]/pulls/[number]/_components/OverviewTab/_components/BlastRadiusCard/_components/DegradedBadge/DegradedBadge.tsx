/* DegradedBadge — "partial data" badge with the reason. Resync is offered only when it can help;
   for `flag_off` just a hint. The resync flow lives in useBlastResync (it mounts the index-state
   query, whose `updatedAt` is the baseline the completion poll compares against). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { BlastDegradedReason } from "@devdigest/shared";
import { Badge, Button } from "@devdigest/ui";
import { useBlastResync } from "@/lib/hooks/blast";
import { canResync } from "../../helpers";
import { s } from "./styles";

interface DegradedBadgeProps {
  reason: BlastDegradedReason | null;
  repoId: string;
  prId: string | null;
}

export function DegradedBadge({ reason, repoId, prId }: DegradedBadgeProps) {
  const t = useTranslations("blast");
  return (
    <div style={s.wrap}>
      <Badge color="var(--warn)" bg="var(--warn-bg)" icon="AlertTriangle">
        {t("degraded.badge")}
        {reason && ` · ${t(`degraded.reason.${reason}`)}`}
      </Badge>
      {reason === "flag_off" && <span style={s.note}>{t("degraded.flagOffHint")}</span>}
      {canResync(reason) && <ResyncAction repoId={repoId} prId={prId} />}
    </div>
  );
}

function ResyncAction({ repoId, prId }: { repoId: string; prId: string | null }) {
  const t = useTranslations("blast");
  const { phase, start, isRunning } = useBlastResync(repoId, prId);
  return (
    <>
      <Button kind="secondary" size="sm" icon="RefreshCw" loading={isRunning} disabled={isRunning} onClick={start}>
        {isRunning ? t("resyncRunning") : t("resync")}
      </Button>
      <span style={phase === "error" ? s.error : s.note} role="status">
        {phase === "done" && t("resyncDone")}
        {phase === "timeout" && t("resyncTimeout")}
        {phase === "error" && t("resyncFailed")}
      </span>
    </>
  );
}
