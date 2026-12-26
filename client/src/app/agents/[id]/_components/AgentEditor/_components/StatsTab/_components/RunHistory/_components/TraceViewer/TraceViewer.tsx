"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { AgentRunHistoryItem } from "@devdigest/shared";
import RunTraceDrawer from "@/components/run-trace/RunTraceDrawer";
import { usePrReviews } from "@/lib/hooks/reviews";
import { s } from "../../styles";

/**
 * Trace drawer of the selected run. The drawer mounts once the PR's reviews are here: without them
 * it would claim the run has no findings. Always mounted, so the loading text is announced.
 */
export function TraceViewer({ run, onClose }: { run: AgentRunHistoryItem | null; onClose: () => void }) {
  const t = useTranslations("agents.stats.history");
  const reviews = usePrReviews(run?.pr_id);
  // A run whose PR was deleted has no reviews to wait for.
  const ready = run != null && (reviews.data != null || !run.pr_id);
  return (
    <>
      <span aria-live="polite" style={s.note}>
        {run && reviews.isLoading ? t("loadingTrace") : ""}
      </span>
      {run && !ready && reviews.isError && (
        <div role="alert" style={s.error}>
          {t("traceError")}
          <Button size="sm" onClick={() => void reviews.refetch()}>
            {t("retry")}
          </Button>
        </div>
      )}
      {ready && (
        <RunTraceDrawer
          key={run.run_id}
          runId={run.run_id}
          prNumber={run.pr_number}
          findings={(reviews.data ?? []).filter((r) => r.run_id === run.run_id).flatMap((r) => r.findings)}
          onClose={onClose}
        />
      )}
    </>
  );
}
