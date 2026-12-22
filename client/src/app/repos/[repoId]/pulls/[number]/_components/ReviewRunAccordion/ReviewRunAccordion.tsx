/* ReviewRunAccordion — one collapsible review RUN (a single agent's pass over
   the PR). Header shows agent + verdict + counts + score + when it ran; the
   body holds that run's VerdictBanner summary and its own FindingsPanel. A PR
   can have many runs (different agents / re-runs over time) — each is separate
   and collapsible so older runs don't bury the latest. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, Badge, Button } from "@devdigest/ui";
import type { ReviewRecord, Verdict } from "@devdigest/shared";
import { FindingsPanel } from "../FindingsPanel";
import { VerdictBanner, countBlockers } from "../VerdictBanner";
import { RunCostBadge } from "@/components/run-cost";
import { useDeleteReview } from "@/lib/hooks/reviews";

const VERDICT_COLOR: Record<string, string> = {
  request_changes: "var(--crit)",
  comment: "var(--warn)",
  approve: "var(--ok)",
};

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function ReviewRunAccordion({
  review,
  prId,
  defaultOpen = false,
  repoFullName,
  headSha,
  targetRunId = null,
  targetFindingId = null,
  targetNonce = 0,
  costUsd,
  onOpenTrace,
}: {
  review: ReviewRecord;
  prId: string;
  defaultOpen?: boolean;
  repoFullName?: string | null;
  headSha?: string | null;
  /** When this matches review.run_id, the accordion opens and scrolls into view
   *  (driven from the Timeline: clicking an agent name navigates here). */
  targetRunId?: string | null;
  /** With targetRunId: the finding to expand + scroll to (instead of the run header). */
  targetFindingId?: string | null;
  targetNonce?: number;
  /** Cost of the run: null = unknown ("—"), undefined = the run itself is gone (no badge). */
  costUsd?: number | null;
  /** Open the run's trace drawer (header "trace" button and the "out-of-scope hidden" line). */
  onOpenTrace?: (runId: string) => void;
}) {
  const t = useTranslations("prReview");
  const [open, setOpen] = React.useState(defaultOpen);
  // The finding to reveal inside this run. Kept here (not read straight from
  // props) so it is cleared on collapse — re-opening later must not re-scroll.
  const [reveal, setReveal] = React.useState<{ findingId: string; n: number } | null>(null);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (!review.run_id || review.run_id !== targetRunId) return;
    setOpen(true);
    if (targetFindingId) setReveal({ findingId: targetFindingId, n: targetNonce });
    else rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [targetRunId, targetFindingId, targetNonce, review.run_id]);
  const toggle = () =>
    setOpen((o) => {
      if (o) setReveal(null);
      return !o;
    });
  const del = useDeleteReview(prId);
  const findings = review.findings;
  const blockers = countBlockers(findings);
  const verdictColor = review.verdict ? VERDICT_COLOR[review.verdict] ?? "var(--text-muted)" : "var(--text-muted)";

  return (
    <div
      ref={rootRef}
      id={review.run_id ? `review-run-${review.run_id}` : undefined}
      style={{
        border: "1px solid var(--border)",
        borderRadius: 10,
        background: "var(--bg-surface)",
        marginBottom: 14,
        overflow: "hidden",
        scrollMarginTop: 16,
      }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") toggle();
        }}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "13px 16px",
          cursor: "pointer",
          color: "var(--text-primary)",
        }}
      >
        <Icon.Cpu size={15} style={{ color: "var(--text-muted)" }} />
        <span style={{ fontWeight: 600, fontSize: 14 }}>{review.agent_name ?? "Agent"}</span>
        {review.verdict && (
          <Badge color={verdictColor} bg="transparent">
            {review.verdict.replace("_", " ")}
          </Badge>
        )}
        <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
          {findings.length} finding{findings.length === 1 ? "" : "s"}
          {blockers > 0 ? ` · ${blockers} blocker${blockers === 1 ? "" : "s"}` : ""}
        </span>
        <span style={{ flex: 1 }} />
        {review.score != null && (
          <Badge mono color="var(--text-secondary)">
            {review.score}
          </Badge>
        )}
        {costUsd !== undefined && <RunCostBadge costUsd={costUsd} />}
        <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
          {formatWhen(review.created_at)}
        </span>
        {review.run_id && onOpenTrace && (
          <Button
            kind="ghost"
            size="sm"
            icon="FileText"
            title={t("timeline.openTrace")}
            onClick={(e) => {
              e.stopPropagation();
              onOpenTrace(review.run_id!);
            }}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {t("runAccordion.trace")}
          </Button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (window.confirm(`Delete this "${review.agent_name ?? "agent"}" review run and its findings?`)) {
              del.mutate(review.id);
            }
          }}
          disabled={del.isPending}
          title="Delete this review run"
          aria-label="Delete this review run"
          style={{
            background: "none",
            border: "none",
            cursor: del.isPending ? "not-allowed" : "pointer",
            color: "var(--text-muted)",
            display: "inline-flex",
            padding: 4,
          }}
        >
          <Icon.Trash size={14} style={del.isPending ? { animation: "ddspin 1s linear infinite" } : undefined} />
        </button>
        <Icon.ChevronDown
          size={16}
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s", color: "var(--text-muted)" }}
        />
      </div>

      {open && (
        <div style={{ padding: "0 16px 16px" }}>
          {review.verdict && (
            <div style={{ marginBottom: 16 }}>
              <VerdictBanner
                verdict={review.verdict as Verdict}
                summary={review.summary}
                score={review.score}
                findingsCount={findings.length}
                blockers={blockers}
                agentName={review.agent_name}
              />
            </div>
          )}
          {review.out_of_scope_dropped > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, fontSize: 12.5, color: "var(--text-muted)" }}>
              <span>{t("runAccordion.outOfScopeHidden", { count: review.out_of_scope_dropped })}</span>
              {review.run_id && onOpenTrace && (
                <button
                  type="button"
                  onClick={() => onOpenTrace(review.run_id!)}
                  style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--accent)", font: "inherit" }}
                >
                  {t("runAccordion.viewTrace")}
                </button>
              )}
            </div>
          )}
          <FindingsPanel
            findings={findings}
            prId={prId}
            repoFullName={repoFullName}
            headSha={headSha}
            revealFindingId={reveal?.findingId ?? null}
            revealNonce={reveal?.n ?? 0}
          />
        </div>
      )}
    </div>
  );
}

export default ReviewRunAccordion;
