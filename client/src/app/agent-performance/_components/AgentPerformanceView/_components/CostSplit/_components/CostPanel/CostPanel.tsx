import React from "react";
import { useTranslations } from "next-intl";
import { Donut, type IconName } from "@devdigest/ui";
import type { PerfCostSegment } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { StatPanel } from "@/components/stats";
import { hasRing, ringColor } from "@/app/agent-performance/_components/AgentPerformanceView/helpers";
import { s } from "../../styles";

/** One split of the known cost, high to low as served; a part with no `key` is named `unnamed`. */
export function CostPanel({
  title,
  icon,
  parts,
  unnamed,
  center,
}: {
  title: string;
  icon: IconName;
  parts: PerfCostSegment[];
  unnamed: string;
  /** Total shown in the middle of the ring. */
  center: string;
}) {
  const t = useTranslations("agentPerformance.cost");
  const segments = parts.map((p, i) => ({
    // Two agents may share a name, so the list is keyed by id.
    id: p.key ?? "",
    label: p.key == null ? unnamed : p.label,
    value: p.value,
    color: ringColor(i),
  }));

  let content;
  if (segments.length === 0) {
    content = <p style={s.empty}>{t("none")}</p>;
  } else if (!hasRing(parts)) {
    // A ring of zeros draws nothing, so only the names and their $0.00 are shown.
    content = (
      <ul style={s.list}>
        {segments.map((seg) => (
          <li key={seg.id} style={s.item}>
            <span style={s.name} title={seg.label}>
              {seg.label}
            </span>
            <span className="tnum">{formatCost(seg.value)}</span>
          </li>
        ))}
      </ul>
    );
  } else {
    content = <Donut segments={segments} formatValue={formatCost} center={center} />;
  }

  return (
    <div role="group" aria-label={title}>
      <StatPanel title={title} icon={icon}>
        {content}
      </StatPanel>
    </div>
  );
}
