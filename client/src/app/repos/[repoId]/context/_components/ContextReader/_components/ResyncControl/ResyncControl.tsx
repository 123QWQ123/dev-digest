"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { ContextResyncPhase } from "@/lib/hooks/context";
import { s } from "./styles";

/** Resync button + its status (polite live region) and failure messages (role="alert"). */
export function ResyncControl({
  phase,
  retryAfterS,
  onResync,
}: {
  phase: ContextResyncPhase;
  retryAfterS: number | null;
  onResync: () => void;
}) {
  const t = useTranslations("context.reader");
  const running = phase === "running";
  return (
    <div style={s.wrap}>
      <Button kind="secondary" size="sm" icon="RefreshCw" loading={running} disabled={running} onClick={onResync}>
        {running ? t("resyncing") : t("resync")}
      </Button>
      {/* Always mounted: a region that appears together with its text is often not announced. */}
      <div role="status" aria-live="polite" style={s.live}>
        {running ? t("resyncing") : ""}
      </div>
      {phase === "error" && (
        <p role="alert" style={s.alert}>
          {t("resyncError")}
        </p>
      )}
      {phase === "throttled" && (
        <p role="alert" style={s.alert}>
          {t("resyncThrottled", { seconds: retryAfterS ?? 1 })}
        </p>
      )}
    </div>
  );
}
