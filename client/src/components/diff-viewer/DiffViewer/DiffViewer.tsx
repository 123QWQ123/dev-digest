/* DiffViewer — basic GitHub-style unified diff viewer. Renders real PrFile.patch
   (unified-diff text from the F1 API) as a list of collapsible FileCards.
   Optional inline comments (Files changed tab): hover a line → "+" → comment,
   posted live to GitHub; existing GitHub review comments render inline.
   Optional Smart Diff: `groups` renders role groups instead of the flat list, and
   `findings` shows the latest review round on the diff. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { PrFile } from "@/lib/types";
import { type DiffCommentApi } from "../comments";
import type { DiffFindingsApi } from "../findings";
import type { DiffTarget } from "../helpers";
import { filesWithFindings, type AlignedGroup } from "../smart-diff";
import { s } from "../styles";
import { FileCard } from "../FileCard";
import { FileGroup } from "../FileGroup";

export function DiffViewer({
  files,
  commenting,
  groups,
  findings,
  reviewRan = false,
  target = null,
  onTargetDismiss,
}: {
  files: PrFile[];
  commenting?: DiffCommentApi;
  /** Smart order: role groups (server order). Absent/null → the flat list. */
  groups?: AlignedGroup[] | null;
  findings?: DiffFindingsApi;
  /** A review has run: group headers show `● N`. */
  reviewRan?: boolean;
  /** Open at this file/line (PR Brief link): its card opens, is outlined, focused and scrolled to. */
  target?: DiffTarget | null;
  /** Another card, group or toolbar control was activated — the owner clears the target. */
  onTargetDismiss?: () => void;
}) {
  const t = useTranslations("shell");
  if (!files || files.length === 0) {
    return <div style={s.empty}>{t("diffViewer.noChangedFiles")}</div>;
  }
  if (groups) {
    const lines = findings?.fileFindingLines ?? null;
    return (
      <div style={s.list}>
        {groups.map((g) => (
          <FileGroup
            key={g.role}
            role={g.role}
            files={g.files}
            findingFiles={lines ? filesWithFindings(g, lines) : null}
            reviewRan={reviewRan}
            commenting={commenting}
            findings={findings}
            target={target}
            onTargetDismiss={onTargetDismiss}
          />
        ))}
      </div>
    );
  }
  return (
    <div style={s.list}>
      {files.map((f) => (
        <FileCard
          key={f.path}
          file={f}
          commenting={commenting}
          findings={findings}
          target={target}
          onTargetDismiss={onTargetDismiss}
        />
      ))}
    </div>
  );
}
