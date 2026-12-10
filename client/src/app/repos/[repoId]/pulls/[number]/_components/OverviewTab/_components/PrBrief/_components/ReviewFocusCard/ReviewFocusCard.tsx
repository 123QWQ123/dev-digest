/* ReviewFocusCard — "read these first": the model's ordered starting points as `file:line — reason`
   buttons. Activating one opens Files changed at that file/line; a file that is only in the blast
   radius map stays here with a "not in this PR's diff" note. Model text is rendered as React text. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, SectionLabel } from "@devdigest/ui";
import type { BriefFocusItem } from "@devdigest/shared";
import { formatFocus, isChangedFile, type OpenFileTarget } from "../../helpers";
import { s } from "./styles";

/** Model order is kept; at most this many items (the server caps too). */
const MAX_FOCUS = 10;

export function ReviewFocusCard({
  items,
  changedFiles,
  onOpenFile,
}: {
  items: BriefFocusItem[];
  changedFiles: ReadonlySet<string>;
  onOpenFile: (target: OpenFileTarget) => void;
}) {
  const t = useTranslations("brief");
  const [notInDiff, setNotInDiff] = React.useState(false);
  const shown = items.slice(0, MAX_FOCUS);

  const open = (item: BriefFocusItem) => {
    if (isChangedFile(item.file, changedFiles)) {
      setNotInDiff(false);
      onOpenFile({ file: item.file, line: item.line });
    } else {
      setNotInDiff(true);
    }
  };

  return (
    <section style={s.card}>
      <SectionLabel icon="ListChecks" right={shown.length > 0 ? <Badge>{shown.length}</Badge> : undefined}>
        {t("reviewFocus")}
      </SectionLabel>
      {shown.length === 0 ? (
        <div style={s.empty}>{t("noFocus")}</div>
      ) : (
        <ul style={s.list}>
          {shown.map((item, i) => (
            <li key={`${i}-${item.file}-${item.line}`}>
              <button type="button" style={s.item} onClick={() => open(item)}>
                <span className="mono" style={s.file}>
                  {formatFocus(item)}
                </span>
                {` — ${item.reason}`}
              </button>
            </li>
          ))}
        </ul>
      )}
      {notInDiff && (
        <div style={s.notice} role="status">
          {t("notInDiff")}
        </div>
      )}
    </section>
  );
}
