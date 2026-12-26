import React from "react";
import { useTranslations } from "next-intl";
import { BarRow } from "@devdigest/ui";
import type { AgentStats } from "@devdigest/shared";
import { StatPanel, formatPercent } from "@/components/stats";
import { s } from "../../styles";

/** Share of the agent's local runs that had the skill in the prompt, in the server's order. */
export function TopSkills({ skills }: { skills: AgentStats["top_skills"] }) {
  const t = useTranslations("agents.stats");
  return (
    <StatPanel title={t("topSkills")} icon="Sparkles">
      {skills.length === 0 ? (
        <div style={s.sub}>{t("noSkills")}</div>
      ) : (
        skills.map((skill) => (
          <BarRow
            key={skill.skill_id}
            label={skill.name}
            value={skill.share}
            max={1}
            suffix={formatPercent(skill.share)}
          />
        ))
      )}
    </StatPanel>
  );
}
