/* CaseCheckResult — the last result of a case as one line (SPEC-06 S6/AC-51, AC-60):
   "Last run passed · expected 1 finding, got 1 · 1.8s · $0.021", or "never run".
   Status is text + icon, never colour only. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { EvalCaseKind, EvalCaseLastResult } from "@devdigest/shared";
import { caseCheckLine } from "../case-helpers";
import { s } from "./styles";

export function CaseCheckResult({ result, kind }: { result: EvalCaseLastResult | null; kind: EvalCaseKind }) {
  const t = useTranslations("eval.checkResult");
  if (!result) return <span style={{ ...s.line, ...s.muted }}>{t("never")}</span>;

  const line = caseCheckLine(result, kind);
  const StatusIcon = line.status === "passed" ? Icon.CheckCircle : Icon.XCircle;
  const details = [`${t("expected", { count: line.expected })}, ${t("got", { count: line.got })}`, line.duration, line.cost];
  return (
    <span style={s.line}>
      <span style={line.status === "passed" ? s.passed : s.failed}>
        <StatusIcon size={13} /> {t(line.status)}
      </span>
      <span style={s.muted}>
        {"· "}
        {details.filter((d) => d != null).join(" · ")}
      </span>
      {result.error && <span style={s.reason}>{t("reason", { reason: result.error })}</span>}
    </span>
  );
}
