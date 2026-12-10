/* CodeLine — one rendered diff line: gutter number, +/- sign, text, plus the
   hover "+" affordance, any anchored comment threads, and an inline composer. */
"use client";

import React from "react";
import { commentTargetFor, type CommentThread, type DiffCommentApi, cs } from "../comments";
import { type Line } from "../helpers";
import type { FindingRecord } from "@devdigest/shared";
import { SEV } from "@devdigest/ui";
import { topSeverity, type DiffFindingsApi } from "../findings";
import { s, lineRowFor, lineSignFor, findingStripeFor, targetLineStyle } from "../styles";
import { LineFindingCards, LineSeverityLabel } from "./LineFindings";
import { CommentThreadView } from "../CommentThreadView";
import { InlineComposer } from "../InlineComposer";

export function CodeLine({
  ln,
  path,
  threads,
  commenting,
  lineFindings,
  findings,
  isTarget = false,
}: {
  ln: Line;
  path: string;
  threads: CommentThread[];
  commenting?: DiffCommentApi;
  /** Review findings anchored on this row (RIGHT side). */
  lineFindings?: FindingRecord[];
  findings?: DiffFindingsApi;
  /** The line a PR Brief link points at: highlighted and scrolled into view. */
  isTarget?: boolean;
}) {
  const rowRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (isTarget) rowRef.current?.scrollIntoView?.({ block: "center" });
  }, [isTarget]);
  const [hover, setHover] = React.useState(false);
  const [composing, setComposing] = React.useState(false);

  if (ln.kind === "hunk") {
    return (
      <div className="mono" style={s.hunk}>
        {ln.text}
      </div>
    );
  }

  const sign = ln.kind === "add" ? "+" : ln.kind === "del" ? "−" : "";
  const target = commenting?.canComment ? commentTargetFor(ln) : null;
  const showAdd = hover && !!target && !composing;
  // Dismissed findings are muted: they contribute no stripe or label.
  const top = lineFindings ? topSeverity(lineFindings) : null;

  return (
    <div
      ref={rowRef}
      aria-current={isTarget ? "location" : undefined}
      style={isTarget ? { ...cs.rowWrap, ...targetLineStyle } : cs.rowWrap}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div
        style={
          findings
            ? { ...lineRowFor(ln.kind), ...findingStripeFor(top ? SEV[top].c : null) }
            : lineRowFor(ln.kind)
        }
      >
        <span className="mono tnum" style={{ ...s.lineNo, position: "relative" }}>
          {showAdd && target && (
            <button
              type="button"
              title="Add a comment on this line"
              aria-label="Add a comment on this line"
              onClick={() => setComposing(true)}
              style={cs.addBtn}
            >
              +
            </button>
          )}
          {ln.newNo ?? ln.oldNo ?? ""}
        </span>
        <span className="mono" style={lineSignFor(ln.kind)}>
          {sign}
        </span>
        <span className="mono" style={s.lineText}>
          {ln.text || " "}
        </span>
        {top && <LineSeverityLabel severity={top} />}
      </div>

      {findings && lineFindings && <LineFindingCards findings={lineFindings} api={findings} />}

      {commenting &&
        commenting.showComments &&
        threads.map((th) => (
          <CommentThreadView key={th.rootId} thread={th} commenting={commenting} path={path} />
        ))}

      {commenting && composing && target && (
        <InlineComposer
          commenting={commenting}
          path={path}
          line={target.line}
          side={target.side}
          onClose={() => setComposing(false)}
        />
      )}
    </div>
  );
}
