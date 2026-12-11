"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, ErrorState, Markdown, Skeleton } from "@devdigest/ui";
import { ApiError } from "@/lib/api-error";
import type { SpecFile } from "@/lib/types";
import { SKELETON_LINE_WIDTHS } from "./constants";
import { DraftEditor } from "./_components/DraftEditor";
import { PaneToolbar } from "./_components/PaneToolbar";
import { ReaderTabs } from "./_components/ReaderTabs";
import { UsedBy } from "./_components/UsedBy";
import { splitDocPath } from "../../helpers";
import { s } from "./styles";

type FileView = { text: string | undefined; isLoading: boolean; error: unknown; onRetry: () => void };

type Tab = "preview" | "edit";

/** Save state of the open document's edits (Edit tab writes to the local clone). */
export type SaveView = { onSave: () => void; isSaving: boolean; failed: boolean; saved: boolean };

/**
 * Right pane: toolbar, Preview / Edit tabs. The edit buffer is owned by the page (lifted state);
 * Save writes it to the repo's local clone (no commit, no push), nothing is kept in browser storage.
 */
export function ReadingPane({
  doc,
  file,
  draft,
  onDraftChange,
  onDiscardDraft,
  save,
}: {
  doc: SpecFile;
  file: FileView;
  draft: string | null;
  onDraftChange: (text: string) => void;
  onDiscardDraft: () => void;
  save: SaveView;
}) {
  const t = useTranslations("context");
  const [tab, setTab] = React.useState<Tab>("preview");
  const hasText = file.text !== undefined;
  const dirty = draft !== null && draft !== file.text;
  const active: Tab = hasText ? tab : "preview";

  const tabs = [
    { id: "preview", label: t("reader.tabPreview") },
    { id: "edit", label: t("reader.tabEdit"), disabled: !hasText },
  ];

  let preview: React.ReactNode;
  if (file.isLoading) {
    preview = (
      <div style={s.skeletons} role="status" aria-label={t("preview.loading")}>
        {SKELETON_LINE_WIDTHS.map((w, i) => (
          <Skeleton key={i} width={w} height={14} />
        ))}
      </div>
    );
  } else if (file.error) {
    const unreadable = file.error instanceof ApiError && file.error.status === 422;
    preview = <ErrorState body={unreadable ? t("preview.loadError") : t("reader.loadFailed")} onRetry={file.onRetry} />;
  } else {
    preview = (
      <div className="skill-prose" style={s.prose}>
        <Markdown>{dirty ? draft : (file.text ?? "")}</Markdown>
      </div>
    );
  }

  return (
    <section style={s.pane} aria-label={doc.path}>
      <ReaderTabs
        tabs={tabs}
        value={active}
        onChange={(id) => setTab(id as Tab)}
        label={t("reader.tabsLabel")}
        leading={
          <span className="mono" style={s.fileName}>
            {splitDocPath(doc.path).name}
          </span>
        }
        trailing={<UsedBy doc={doc} />}
      >
        <div style={s.body}>
          <PaneToolbar doc={doc} />
          {dirty && (
            <div style={s.draftRow}>
              <Badge color="var(--warn)">{t("reader.unsavedDraft")}</Badge>
              <Button
                kind="primary"
                size="sm"
                icon="Check"
                loading={save.isSaving}
                disabled={save.isSaving}
                onClick={save.onSave}
              >
                {save.isSaving ? t("reader.saving") : t("reader.save")}
              </Button>
              <Button kind="ghost" size="sm" disabled={save.isSaving} onClick={onDiscardDraft}>
                {t("reader.discardDraft")}
              </Button>
            </div>
          )}
          <div aria-live="polite" style={s.status}>
            {save.saved && t("reader.saved")}
          </div>
          {save.failed && (
            <p role="alert" style={s.error}>
              {t("reader.saveError")}
            </p>
          )}
          {active === "edit" ? <DraftEditor value={draft ?? file.text ?? ""} onChange={onDraftChange} /> : preview}
        </div>
      </ReaderTabs>
    </section>
  );
}
