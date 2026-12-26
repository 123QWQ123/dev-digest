/* CI runs table — shared by the CI Runs page (with the Agent column) and the agent's CI tab (without it). */
import { useTranslations } from "next-intl";
import type { CiRunRow } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { safeHttpUrl } from "@/lib/github-urls";
import { formatDuration, provenanceParts, relativeTimeLabel, verdictKey } from "./helpers";
import { s } from "./styles";

const NONE = "—";
const SEVERITIES = ["critical", "warning", "suggestion"] as const;

export function CiRunsTable({ runs, showAgent }: { runs: CiRunRow[]; showAgent: boolean }) {
  const t = useTranslations("ci.runs");
  const columns = [
    "time",
    "repo",
    "pr",
    ...(showAgent ? ["agent"] : []),
    "verdict",
    "findings",
    "cost",
    "duration",
    "runConfig",
    "job",
  ];

  return (
    <div style={s.scroll}>
      <table style={s.table}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col" style={s.th}>
                {t(`table.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => {
            const verdict = verdictKey(r.verdict);
            const seconds = formatDuration(r.duration_ms);
            const jobUrl = safeHttpUrl(r.job_url);
            return (
              <tr key={r.id}>
                <td style={s.td} title={r.ran_at ? new Date(r.ran_at).toLocaleString() : undefined}>
                  {relativeTimeLabel(r.ran_at) ?? NONE}
                </td>
                <td style={s.td}>{r.repo ?? NONE}</td>
                <td style={s.td}>
                  {r.pr_number == null ? NONE : r.pr_title ? `#${r.pr_number} ${r.pr_title}` : `#${r.pr_number}`}
                </td>
                {showAgent && <td style={s.td}>{r.agent_name ?? NONE}</td>}
                <td style={s.td}>
                  <span style={s.verdict(verdict)}>{t(`verdict.${verdict}`)}</span>
                </td>
                <td style={s.td}>
                  {r.critical == null && r.warning == null && r.suggestion == null
                    ? NONE
                    : SEVERITIES.map((k) => `${t(`severity.${k}`)} ${r[k] ?? 0}`).join(" · ")}
                </td>
                <td style={s.td}>{formatCost(r.cost_usd)}</td>
                <td style={s.td}>{seconds == null ? NONE : t("durationSeconds", { n: seconds })}</td>
                <td style={s.td}>
                  {r.model ?? NONE}
                  <span style={s.provenance}>
                    {provenanceParts(r)
                      .map((p) => t(`provenance.${p.key}`, { value: p.value }))
                      .join(" · ")}
                  </span>
                </td>
                <td style={s.td}>
                  {jobUrl && (
                    <a href={jobUrl} target="_blank" rel="noopener noreferrer">
                      {t("jobLink")}
                    </a>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
