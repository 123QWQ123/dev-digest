/* DatasetWarning — shown when compared/plotted runs used different dataset versions (SPEC-06 AC-35). */
"use client";

import { useTranslations } from "next-intl";
import type { EvalDatasetWarning } from "@devdigest/shared";

export function DatasetWarning({ warning }: { warning: EvalDatasetWarning | null | undefined }) {
  const t = useTranslations("eval.trend");
  if (!warning) return null;
  return (
    <div
      role="note"
      style={{
        fontSize: 13,
        padding: "8px 12px",
        borderRadius: 6,
        border: "1px solid var(--warn, #f5a524)",
        color: "var(--text-primary)",
      }}
    >
      {t("datasetWarning", { a: warning.a, b: warning.b })}
    </div>
  );
}
