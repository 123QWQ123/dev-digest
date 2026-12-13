/* CompareDialog — two eval runs side by side with deltas, prompt diff and Promote (SPEC-06 AC-35, 37..39).
   Esc closes it and focus returns to the control that opened it. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, ErrorState, Modal, Skeleton } from "@devdigest/ui";
import { ApiError } from "@/lib/api-error";
import { useEvalCompare, usePromoteEvalRun } from "@/lib/hooks/evals";
import { formatCost } from "@/components/run-cost";
import { DatasetWarning } from "@/components/evals/DatasetWarning";
import { formatDeltaPoints, formatRatio } from "@/lib/eval-format";
import { lineDiff } from "./helpers";
import { s } from "./styles";

/** `olderId` = run a, `newerId` = run b (the one Promote applies). */
export function CompareDialog({ olderId, newerId, onClose }: { olderId: string; newerId: string; onClose: () => void }) {
  const t = useTranslations("eval.compare");
  const compare = useEvalCompare(olderId, newerId);
  const promote = usePromoteEvalRun();
  const bodyRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    bodyRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount/unmount only; onClose identity may change
  }, []);

  const data = compare.data;
  const diff = React.useMemo(() => (data ? lineDiff(data.prompt_a, data.prompt_b) : []), [data]);
  const promoteError =
    promote.error instanceof ApiError ? promote.error.message : promote.error ? t("promoteError") : null;

  const rows = data
    ? [
        { key: "recall", a: formatRatio(data.a.metrics?.recall), b: formatRatio(data.b.metrics?.recall), d: formatDeltaPoints(data.deltas.recall) },
        { key: "precision", a: formatRatio(data.a.metrics?.precision), b: formatRatio(data.b.metrics?.precision), d: formatDeltaPoints(data.deltas.precision) },
        { key: "citation", a: formatRatio(data.a.metrics?.grounding_pass_rate), b: formatRatio(data.b.metrics?.grounding_pass_rate), d: formatDeltaPoints(data.deltas.grounding_pass_rate) },
        { key: "cost", a: formatCost(data.a.cost_usd), b: formatCost(data.b.cost_usd), d: "" },
      ]
    : [];

  return (
    <Modal
      width={760}
      title={t("title")}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          {data && !data.promotable && (
            <span style={s.hint}>
              {data.promote_hint ? t("notPromotable", { hint: data.promote_hint }) : t("notPromotableNoHint")}
            </span>
          )}
          {promote.isSuccess && <span role="status">{t("promoted", { version: promote.data.version })}</span>}
          {promoteError && (
            <span role="alert" style={s.error}>
              {promoteError}
            </span>
          )}
          <Button
            kind="primary"
            disabled={!data?.promotable || promote.isPending || promote.isSuccess}
            loading={promote.isPending}
            onClick={() => promote.mutate(newerId)}
          >
            {promote.isPending ? t("promoting") : t("promote")}
          </Button>
        </div>
      }
    >
      <div ref={bodyRef} tabIndex={-1} style={s.body}>
        {compare.isLoading && <Skeleton height={160} />}
        {compare.isError && <ErrorState title={t("loadError")} onRetry={() => void compare.refetch()} />}
        {data && (
          <>
            <DatasetWarning warning={data.dataset_warning} />
            <table style={s.table}>
              <thead>
                <tr>
                  <th scope="col" style={s.th}>{t("metric")}</th>
                  <th scope="col" style={s.th}>{t("runA")}</th>
                  <th scope="col" style={s.th}>{t("runB")}</th>
                  <th scope="col" style={s.th}>{t("delta")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <th scope="row" style={{ ...s.td, textAlign: "left", fontWeight: 500 }}>{t(`metrics.${r.key}`)}</th>
                    <td style={s.td}>{r.a}</td>
                    <td style={s.td}>{r.b}</td>
                    <td style={s.td}>{r.d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3 style={s.heading}>{t("promptHeading")}</h3>
            {data.prompt_a === data.prompt_b ? (
              <div>{t("promptSame")}</div>
            ) : (
              <pre style={s.diff} className="mono" tabIndex={0} aria-label={t("promptHeading")}>
                {diff.map((l, i) => (
                  <div key={i} style={s.line(l.type)}>
                    {l.type === "add" ? "+ " : l.type === "del" ? "− " : "  "}
                    {l.text}
                    {l.type !== "same" && <span className="sr-only"> ({l.type === "add" ? t("added") : t("removed")})</span>}
                  </div>
                ))}
              </pre>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
