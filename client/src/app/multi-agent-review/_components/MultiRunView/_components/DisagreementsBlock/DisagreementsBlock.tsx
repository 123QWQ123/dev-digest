/* "Where agents disagree": every finding group with one take per agent; optional conflicts-only filter. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SeverityBadge, Toggle, type Severity } from "@devdigest/ui";
import type { AgentColumn, FindingGroup, GroupTake } from "@devdigest/shared";
import { TruncatedText } from "@/app/multi-agent-review/_components/TruncatedText";
import { isConflict } from "./helpers";
import { s } from "./styles";

interface DisagreementsBlockProps {
  /** Groups in server order — no client-side re-grouping. */
  groups: FindingGroup[];
  columns: AgentColumn[];
}

export function DisagreementsBlock({ groups, columns }: DisagreementsBlockProps) {
  const t = useTranslations("multiAgent.disagree");
  const [onlyConflicts, setOnlyConflicts] = React.useState(false);
  const runningRuns = new Set(columns.filter((c) => c.status === "running").map((c) => c.run_id));

  const shown = onlyConflicts ? groups.filter(isConflict) : groups;

  // The server reports `run_failed` for a column that is still running; show it as pending instead.
  const takeText = (take: GroupTake): React.ReactNode => {
    if (take.take === "did_not_flag") return t("didNotFlag");
    if (take.take === "run_failed") return runningRuns.has(take.run_id) ? t("running") : t("runFailed");
    return <SeverityBadge severity={take.take as Severity} compact />;
  };

  return (
    <section style={s.root} aria-labelledby="disagree-title">
      <div style={s.head}>
        <h2 id="disagree-title" style={s.title}>{t("title")}</h2>
        <label style={s.switch}>
          <Toggle on={onlyConflicts} onChange={setOnlyConflicts} ariaLabel={t("onlyConflicts")} />
          {t("onlyConflicts")}
        </label>
      </div>
      {groups.length === 0 && <p style={s.muted}>{t("empty")}</p>}
      {groups.length > 0 && shown.length === 0 && <p style={s.muted}>{t("noConflicts")}</p>}
      <ul style={s.list}>
        {shown.map((g) => (
          <li key={`${g.file}:${g.start_line}:${g.title}`} style={s.group}>
            <span style={s.loc}>
              <TruncatedText text={`${g.file}:${g.start_line}`} mono />
            </span>
            <span style={s.groupTitle}>
              <TruncatedText text={g.title} />
            </span>
            <ul style={s.takes}>
              {g.takes.map((take) => (
                <li key={take.run_id} style={s.take}>
                  <span>{take.agent_name}</span>
                  {takeText(take)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
