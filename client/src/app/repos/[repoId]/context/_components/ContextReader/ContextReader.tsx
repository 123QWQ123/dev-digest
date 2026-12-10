"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { useContextFile, useContextFiles, useContextResync } from "@/lib/hooks/context";
import { DiscardConfirm } from "./_components/DiscardConfirm";
import { DocPanel } from "./_components/DocPanel";
import { ReaderFooter } from "./_components/ReaderFooter";
import { ReadingPane } from "./_components/ReadingPane";
import { ResyncControl } from "./_components/ResyncControl";
import { filterDocs, sumTokens } from "./helpers";
import { useDraftGuard } from "./useDraftGuard";
import { useSelectedPath } from "./useSelectedPath";
import { s } from "./styles";

/** The Project Context page body: a document panel next to a reading pane (Preview / unsaved-draft Edit). */
export function ContextReader({ repoId }: { repoId: string }) {
  const t = useTranslations("context");
  const files = useContextFiles(repoId);
  const resync = useContextResync(repoId);
  const [filter, setFilter] = React.useState("");
  const [draftState, setDraftState] = React.useState<{ path: string; text: string } | null>(null);

  const all = React.useMemo(() => files.data ?? [], [files.data]);
  const { path, found, select } = useSelectedPath(all);
  const doc = found ? all.find((d) => d.path === path) : undefined;
  const file = useContextFile(repoId, doc?.path);

  // A draft belongs to one document; it never shows up on another one.
  const draft = draftState && draftState.path === doc?.path ? draftState.text : null;
  const dirty = draft !== null && draft !== file.data?.content;
  const discardDraft = React.useCallback(() => setDraftState(null), []);
  const guard = useDraftGuard(dirty, discardDraft);

  const resyncProps = { phase: resync.phase, retryAfterS: resync.retryAfterS, onResync: () => guard.guard(resync.start) };

  let body: React.ReactNode;
  if (files.isLoading) {
    body = (
      <div style={s.skeletons}>
        <Skeleton height={36} />
        <Skeleton height={36} />
        <Skeleton height={36} />
      </div>
    );
  } else if (files.isError) {
    body = <ErrorState body={t("loadError")} onRetry={() => void files.refetch()} />;
  } else if (all.length === 0) {
    body = (
      <>
        <EmptyState icon="Folder" title={t("empty.title")} body={t("empty.body")} />
        <ResyncControl {...resyncProps} />
      </>
    );
  } else {
    body = (
      <div style={s.layout}>
        <DocPanel
          docs={filterDocs(all, filter)}
          selectedPath={path}
          filter={filter}
          onFilterChange={setFilter}
          onSelect={(next) => next !== path && guard.guard(() => select(next))}
          resync={resyncProps}
        />
        {doc ? (
          <ReadingPane
            key={doc.path}
            doc={doc}
            file={{
              text: file.data?.content ?? undefined,
              isLoading: file.isLoading,
              error: file.error,
              onRetry: () => void file.refetch(),
            }}
            draft={draft}
            onDraftChange={(text) => setDraftState({ path: doc.path, text })}
            onDiscardDraft={discardDraft}
          />
        ) : (
          <p style={s.notFound}>{t("reader.notFound")}</p>
        )}
      </div>
    );
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <h1 style={s.title}>{t("page.heading")}</h1>
        <p style={s.subtitle}>{t("page.subtitle")}</p>
      </div>
      {body}
      {all.length > 0 && !files.isError && (
        <ReaderFooter files={all.length} tokens={sumTokens(all)} lastSync={resync.lastSync} />
      )}
      {guard.confirmOpen && <DiscardConfirm onDiscard={guard.discard} onKeepEditing={guard.keepEditing} />}
    </div>
  );
}
