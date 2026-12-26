import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { AgentRunHistoryItem } from "@devdigest/shared";
import { NO_COST, formatCost, formatTokenCount } from "@/components/run-cost";
import { safeHttpUrl } from "@/lib/github-urls";
import { s } from "../../styles";
import { formatRunTime } from "./helpers";

/** A local run opens its trace; a CI run has none and links to GitHub when the link is safe. */
export function HistoryRow({ run, onViewTrace }: { run: AgentRunHistoryItem; onViewTrace: () => void }) {
  const t = useTranslations("agents.stats.history");
  const time = formatRunTime(run.ran_at);
  const githubUrl = run.source === "ci" ? safeHttpUrl(run.github_url) : null;
  return (
    <tr>
      <td style={s.td}>{time}</td>
      <td style={s.td}>{run.pr_number == null ? NO_COST : t("prNumber", { number: String(run.pr_number) })}</td>
      <td className="tnum" style={s.td}>
        {run.tokens == null ? NO_COST : formatTokenCount(run.tokens)}
      </td>
      <td className="tnum" style={s.td}>
        {formatCost(run.cost_usd)}
      </td>
      <td className="tnum" style={s.td}>
        {run.findings ?? NO_COST}
      </td>
      <td style={s.td}>{t(`sources.${run.source}`)}</td>
      <td style={s.td}>
        {run.source === "local" && (
          <Button kind="ghost" size="sm" aria-label={t("viewTraceAt", { time })} onClick={onViewTrace}>
            {t("viewTrace")}
          </Button>
        )}
        {githubUrl && (
          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("openGithubAt", { time })}
            style={s.link}
          >
            {t("openGithub")}
          </a>
        )}
      </td>
    </tr>
  );
}
