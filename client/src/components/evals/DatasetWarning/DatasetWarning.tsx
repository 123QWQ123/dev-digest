/* DatasetWarning — shown when compared/plotted runs used different dataset versions (SPEC-06 AC-35). */
"use client";

import { useTranslations } from "next-intl";
import type { EvalDatasetWarning } from "@devdigest/shared";
import { s } from "./styles";

export function DatasetWarning({ warning }: { warning: EvalDatasetWarning | null | undefined }) {
  const t = useTranslations("eval.trend");
  if (!warning) return null;
  return (
    <div role="note" style={s.note}>
      {t("datasetWarning", { a: warning.a, b: warning.b })}
    </div>
  );
}
