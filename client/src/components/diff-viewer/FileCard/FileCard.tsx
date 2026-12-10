/* FileCard — one collapsible file in the diff: header (path, +/- stat, comment
   count) and, when open, its parsed lines plus any outdated comments. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SEV } from "@devdigest/ui";
import type { FindingRecord } from "@devdigest/shared";
import type { PrFile } from "@/lib/types";
import { AUTO_EXPAND_MAX_LINES } from "../constants";
import { lineInHunks, parsePatch, targetKey, type DiffTarget, type Line } from "../helpers";
import {
  buildThreads,
  keysForLine,
  partitionThreads,
  type CommentThread,
  type DiffCommentApi,
} from "../comments";
import { findingsByPath, partitionFindings, topSeverity, type DiffFindingsApi } from "../findings";
import { s, fs, chevronFor, targetCardStyle } from "../styles";
import { CodeLine } from "../CodeLine";
import { OutdatedComments } from "../OutdatedComments";
import { UnanchoredFindings } from "../UnanchoredFindings";

/** Threads anchored to a given parsed line (RIGHT=new, LEFT=old). */
function threadsForLine(ln: Line, matched: Map<string, CommentThread[]>): CommentThread[] {
  if (matched.size === 0) return [];
  const out: CommentThread[] = [];
  for (const key of keysForLine(ln)) {
    const list = matched.get(key);
    if (list) out.push(...list);
  }
  return out;
}

/** Review findings anchored on a given parsed line (new side only). */
function findingsForLine(ln: Line, byKey: Map<string, FindingRecord[]>): FindingRecord[] {
  if (byKey.size === 0 || ln.kind === "del" || ln.kind === "hunk" || ln.newNo == null) return [];
  return byKey.get(`RIGHT:${ln.newNo}`) ?? [];
}

export function FileCard({
  file,
  commenting,
  findings,
  openCommand,
  target = null,
  onTargetDismiss,
}: {
  file: PrFile;
  commenting?: DiffCommentApi;
  findings?: DiffFindingsApi;
  /** Group-level "collapse/expand all files"; each new `nonce` applies `open` once. */
  openCommand?: { open: boolean; nonce: number } | null;
  /** Set by a PR Brief link; this card is the target when `target.file` is its path. */
  target?: DiffTarget | null;
  /** The user activated something other than the target: clear the target. */
  onTargetDismiss?: () => void;
}) {
  const t = useTranslations("shell");
  const tp = useTranslations("prReview");
  const isTarget = target?.file === file.path;
  const tKey = isTarget ? targetKey(target) : null;
  const [open, setOpen] = React.useState(
    isTarget || (file.additions ?? 0) + (file.deletions ?? 0) <= AUTO_EXPAND_MAX_LINES
  );
  // A card that becomes the target while mounted opens (render-time adjust, no effect).
  const [seenTarget, setSeenTarget] = React.useState(tKey);
  if (tKey !== seenTarget) {
    setSeenTarget(tKey);
    if (tKey) setOpen(true);
  }
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  // Apply a group command once per nonce (render-time adjust, no effect).
  const [seenNonce, setSeenNonce] = React.useState(openCommand?.nonce ?? 0);
  if (openCommand && openCommand.nonce !== seenNonce) {
    setSeenNonce(openCommand.nonce);
    setOpen(openCommand.open);
  }
  const lines = React.useMemo(() => parsePatch(file.patch), [file.patch]);
  // The target line is scrolled to by its CodeLine; without a shown line the card header is.
  const targetLineShown = isTarget && lineInHunks(lines, target?.line ?? null);
  // Runs on mount too, so a card remounted by the Smart Diff list swap takes focus again (AC-38).
  React.useEffect(() => {
    if (!tKey) return;
    if (!targetLineShown) cardRef.current?.scrollIntoView?.({ block: "start" });
    cardRef.current?.focus({ preventScroll: true });
  }, [tKey, targetLineShown]);

  // Keys of the lines actually rendered; comments/findings anchor on these.
  const renderedKeys = React.useMemo(() => {
    const keys = new Set<string>();
    for (const ln of lines) for (const k of keysForLine(ln)) keys.add(k);
    return keys;
  }, [lines]);

  // Group this file's comments into threads, then split into ones we can anchor
  // to a rendered line vs. "outdated" (GitHub dropped the line / it's not here).
  const comments = commenting?.comments;
  const { matched, outdated } = React.useMemo(() => {
    if (!comments) return { matched: new Map<string, CommentThread[]>(), outdated: [] };
    const fileThreads = buildThreads(comments.filter((c) => c.path === file.path));
    return partitionThreads(fileThreads, renderedKeys);
  }, [comments, file.path, renderedKeys]);

  // Same split for this file's review findings.
  const allFindings = findings?.findings;
  const fileFindings = React.useMemo(
    () => (allFindings ? (findingsByPath(allFindings).get(file.path) ?? []) : []),
    [allFindings, file.path],
  );
  const { byKey, unanchored } = React.useMemo(
    () => partitionFindings(fileFindings, renderedKeys),
    [fileFindings, renderedKeys],
  );
  const hasFindingDot = (findings?.fileFindingLines?.get(file.path)?.length ?? 0) > 0;
  const dotSeverity = topSeverity(fileFindings);

  const commentCount = commenting
    ? commenting.comments.filter((c) => c.path === file.path).length
    : 0;

  return (
    <div
      ref={cardRef}
      role="group"
      aria-label={file.path}
      aria-current={isTarget ? "location" : undefined}
      tabIndex={isTarget ? -1 : undefined}
      style={isTarget ? { ...s.fileCard, ...targetCardStyle } : s.fileCard}
    >
      <div
        onClick={() => {
          if (!isTarget) onTargetDismiss?.();
          setOpen((o) => !o);
        }}
        style={s.fileHeader}
      >
        <Icon.ChevronRight size={13} style={chevronFor(open)} />
        <Icon.FileText size={14} style={s.fileIcon} />
        <span className="mono" style={s.filePath}>
          {file.path}
        </span>
        <span className="mono tnum" style={s.fileStat}>
          <span style={s.addText}>+{file.additions}</span>{" "}
          <span style={s.delText}>−{file.deletions}</span>
        </span>
        {hasFindingDot && (
          <span
            role="img"
            aria-label={tp("smartDiff.fileHasFindings")}
            style={fs.dot(dotSeverity ? SEV[dotSeverity].c : "var(--accent)")}
          />
        )}
        {commentCount > 0 && (
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--text-muted)" }}
          >
            <Icon.MessageSquare size={12} />
            {commentCount}
          </span>
        )}
      </div>
      {open && (
        <div style={s.fileBody}>
          {lines.length === 0 ? (
            <div style={s.noDiff}>{t("diffViewer.noDiffText")}</div>
          ) : (
            lines.map((ln, i) => (
              <CodeLine
                key={i}
                ln={ln}
                path={file.path}
                threads={threadsForLine(ln, matched)}
                commenting={commenting}
                lineFindings={findingsForLine(ln, byKey)}
                findings={findings}
                isTarget={targetLineShown && ln.kind !== "hunk" && ln.kind !== "del" && ln.newNo === target?.line}
              />
            ))
          )}
          {commenting && commenting.showComments && <OutdatedComments threads={outdated} />}
          {findings && findings.showFindings && (
            <UnanchoredFindings findings={unanchored} api={findings} />
          )}
        </div>
      )}
    </div>
  );
}
