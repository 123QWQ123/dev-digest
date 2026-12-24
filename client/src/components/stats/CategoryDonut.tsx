/* CategoryDonut — findings-by-category ring with integer counts in the legend. */
import React from "react";
import { Donut } from "@devdigest/ui";
import type { CategoryCount } from "@devdigest/shared";
import { categoryColor } from "./helpers";

export function CategoryDonut({
  data,
  empty,
  formatValue = String,
}: {
  data: CategoryCount[];
  empty: string;
  /** Legend value of a category, e.g. count and share. */
  formatValue?: (count: number) => string;
}) {
  if (data.length === 0) {
    return <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "24px 0" }}>{empty}</div>;
  }
  return (
    <Donut
      segments={data.map((d) => ({ label: d.category, value: d.count, color: categoryColor(d.category) }))}
      formatValue={formatValue}
      center={String(data.reduce((sum, d) => sum + d.count, 0))}
    />
  );
}
