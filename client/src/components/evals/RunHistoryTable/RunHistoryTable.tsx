/* RunHistoryTable — eval run history, newest first (SPEC-06 AC-31, also used by the agent dashboard). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { EvalRunSummary } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost";
import { EVAL_NA, formatCounter, formatRatio } from "@/lib/eval-format";
import { s } from "./styles";

const AGENT_COLUMNS = [
  "date",
  "prompt",
  "model",
  "dataset",
  "recall",
  "precision",
  "citation",
  "traces",
  "unlabeled",
  "trials",
  "cost",
  "status",
] as const;

/** S7/AC-15: a skill's history shows the skill version and the host agent instead of the prompt version. */
const SKILL_COLUMNS = [
  "date",
  "skillVersion",
  "host",
  "model",
  "dataset",
  "recall",
  "precision",
  "citation",
  "traces",
  "trials",
  "cost",
  "status",
] as const;

const byNewest = (a: EvalRunSummary, b: EvalRunSummary) => Date.parse(b.started_at) - Date.parse(a.started_at);
const versionLabel = (v: number | null) => (v == null ? EVAL_NA : `v${v}`);
/** Host column of a skill run: "name · vN", "—" when the run has no host. */
const hostLabel = (r: EvalRunSummary) =>
  r.host_agent_name == null ? EVAL_NA : `${r.host_agent_name} · ${versionLabel(r.host_agent_version)}`;

/** With `onCompare`, finished runs get a checkbox and a Compare button enabled only for exactly two (AC-37). */
export function RunHistoryTable({
  runs,
  onCompare,
  variant = "agent",
}: {
  runs: readonly EvalRunSummary[];
  /** `skill`: runs of a skill (no Compare, no unlabeled counter). */
  variant?: "agent" | "skill";
  onCompare?: (olderId: string, newerId: string) => void;
}) {
  const t = useTranslations("eval.runHistory");
  const tc = useTranslations("eval.compare");
  const columns = variant === "skill" ? SKILL_COLUMNS : AGENT_COLUMNS;
  const rows = React.useMemo(() => [...runs].sort(byNewest), [runs]);
  const [selected, setSelected] = React.useState<string[]>([]);
  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const compare = () => {
    const [x, y] = rows.filter((r) => selected.includes(r.id));
    // rows are newest first, so x is the newer run
    if (x && y) onCompare?.(y.id, x.id);
  };
  return (
    <div style={s.scroll}>
      {onCompare && (
        <div style={s.compareBar}>
          <Button kind="secondary" size="sm" disabled={selected.length !== 2} onClick={compare}>
            {tc("compare")}
          </Button>
          <span style={s.reason}>{tc("selectHint")}</span>
        </div>
      )}
      <table style={s.table}>
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr>
            {onCompare && <th scope="col" style={s.th} />}
            {columns.map((c) => (
              <th key={c} scope="col" style={s.th}>
                {t(`columns.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {onCompare && (
                <td style={s.td}>
                  <input
                    type="checkbox"
                    aria-label={tc("select", { date: new Date(r.started_at).toLocaleString() })}
                    disabled={r.status !== "done"}
                    checked={selected.includes(r.id)}
                    onChange={() => toggle(r.id)}
                  />
                </td>
              )}
              <td style={s.td}>{new Date(r.started_at).toLocaleString()}</td>
              {variant === "skill" ? (
                <>
                  <td style={s.td}>{r.skill_version == null ? EVAL_NA : `v${r.skill_version}`}</td>
                  <td style={s.td}>{hostLabel(r)}</td>
                </>
              ) : (
                <td style={s.td}>{r.agent_version == null ? EVAL_NA : `v${r.agent_version}`}</td>
              )}
              <td style={s.td}>{r.model ?? EVAL_NA}</td>
              <td style={s.td}>{`v${r.dataset_version}`}</td>
              <td style={s.td}>{formatRatio(r.metrics?.recall)}</td>
              <td style={s.td}>{formatRatio(r.metrics?.precision)}</td>
              <td style={s.td}>{formatRatio(r.metrics?.grounding_pass_rate)}</td>
              <td style={s.td}>
                {r.metrics ? `${formatCounter(r.metrics.traces_passed)}/${r.metrics.traces_total}` : EVAL_NA}
              </td>
              {variant === "agent" && <td style={s.td}>{formatCounter(r.metrics?.unlabeled)}</td>}
              <td style={s.td}>{r.trials}</td>
              <td style={s.td}>{formatCost(r.cost_usd)}</td>
              <td style={s.td}>
                {t(`status.${r.status}`)}
                {r.status === "failed" && r.error && <span style={s.reason}>{r.error}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
