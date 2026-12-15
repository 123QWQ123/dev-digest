/* RunCaseControl — starts a single-case run of one saved case and shows its progress (SPEC-06 S6/AC-49, AC-50, AC-61).
   `running` comes from the server (`check_running`), so the state also shows after a page reload. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { ApiError } from "@/lib/api-error";
import { useRunEvalCase } from "@/lib/hooks/evals";
import { s } from "./styles";

export function RunCaseControl({
  caseId,
  caseName,
  running,
  hostAgentId,
  label,
}: {
  caseId: string;
  caseName: string;
  /** The server reports a check of this case in progress. */
  running: boolean;
  /** Skill cases: the selected host agent (omitted → the server picks its default). */
  hostAgentId?: string;
  /** Visible button text; defaults to "Run". */
  label?: string;
}) {
  const t = useTranslations("eval.runCase");
  const run = useRunEvalCase();
  const busy = running || run.isPending;
  const error = run.error ? (run.error instanceof ApiError ? run.error.message : t("error")) : null;

  return (
    <span style={s.wrap}>
      <Button
        kind="ghost"
        size="sm"
        icon="Play"
        aria-label={t("runNamed", { name: caseName })}
        disabled={busy}
        loading={busy}
        onClick={() => run.mutate({ caseId, hostAgentId })}
      >
        {busy ? t("running") : (label ?? t("run"))}
      </Button>
      {/* Always mounted so the change is announced (client/INSIGHTS.md). */}
      <span aria-live="polite" style={s.status}>
        {busy ? t("runningStatus", { name: caseName }) : null}
      </span>
      {error && (
        <span role="alert" style={s.error}>
          {error}
        </span>
      )}
    </span>
  );
}
