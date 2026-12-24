/* CategoryDonut — findings-by-category ring; the legend has every category with its count and share. */
import React from "react";
import { useTranslations } from "next-intl";
import { Donut } from "@devdigest/ui";
import type { CategoryCount } from "@devdigest/shared";
import { categoryColor, toCategoryRows, toPercent } from "./helpers";

export function CategoryDonut({ data, empty }: { data: CategoryCount[]; empty: string }) {
  const t = useTranslations("stats");
  const total = data.reduce((sum, d) => sum + d.count, 0);
  if (total === 0) {
    return <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "24px 0" }}>{empty}</div>;
  }
  return (
    <Donut
      segments={toCategoryRows(data).map((d) => ({
        label: d.category,
        value: d.count,
        color: categoryColor(d.category),
      }))}
      formatValue={(count) => t("categoryShare", { count, percent: toPercent(count / total) ?? 0 })}
      center={String(total)}
    />
  );
}
