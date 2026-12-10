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
import { s } from "./styles";

type FileView = { text: string | undefined; isLoading: boolean; error: unknown; onRetry: () => void };

type Tab = "preview" | "edit";

/**
 * Right pane: toolbar, Preview / Edit tabs. The draft is owned by the page (lifted state) and
 * never leaves it: no request, no storage.
 */
export function ReadingPane({
  doc,
  file,
  draft,
  onDraftChange,
  onDiscardDraft,
}: {
  doc: SpecFile;
  file: FileView;
  draft: string | null;
  onDraftChange: (text: string) => void;
  onDiscardDraft: () => void;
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
    preview = (
      <ErrorState
        body={unreadable ? t("preview.loadError") : t("reader.loadFailed")}
        onRetry={file.onRetry}
      />
    );
  } else {
    preview = (
      <div className="skill-prose" style={s.body}>
        <Markdown>{dirty ? draft : (file.text ?? "")}</Markdown>
      </div>
    );
  }

  return (
    <section style={s.pane} aria-label={doc.path}>
      <PaneToolbar doc={doc} />
      {dirty && (
        <div style={s.draftRow}>
          <Badge color="var(--warn)">{t("reader.unsavedDraft")}</Badge>
          <Button kind="ghost" size="sm" onClick={onDiscardDraft}>
            {t("reader.discardDraft")}
          </Button>
        </div>
      )}
      <ReaderTabs tabs={tabs} value={active} onChange={(id) => setTab(id as Tab)} label={t("reader.tabsLabel")}>
        {active === "edit" ? (
          <DraftEditor value={draft ?? file.text ?? ""} onChange={onDraftChange} />
        ) : (
          preview
        )}
      </ReaderTabs>
    </section>
  );
}
