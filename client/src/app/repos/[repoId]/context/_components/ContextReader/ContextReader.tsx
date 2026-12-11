"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { useContextFile, useContextFiles, useContextResync, useSaveContextFile } from "@/lib/hooks/context";
import { useActiveRepo } from "@/lib/repo-context";
import { DiscardConfirm } from "./_components/DiscardConfirm";
import { DocPanel } from "./_components/DocPanel";
import { ReaderFooter } from "./_components/ReaderFooter";
import { ReadingPane } from "./_components/ReadingPane";
import { ResyncControl } from "./_components/ResyncControl";
import { filterDocs, sumTokens } from "./helpers";
import { useDraftGuard } from "./useDraftGuard";
import { useSelectedPath } from "./useSelectedPath";
import { s } from "./styles";

/** The Project Context page body: a document panel next to a reading pane (Preview / Edit, saved to the local clone). */
export function ContextReader({ repoId }: { repoId: string }) {
  const t = useTranslations("context");
  const files = useContextFiles(repoId);
  const resync = useContextResync(repoId);
  const save = useSaveContextFile(repoId);
  const { repos } = useActiveRepo();
  const repoName = repos.find((r) => r.id === repoId)?.full_name ?? null;
  const [filter, setFilter] = React.useState("");
  const [draftState, setDraftState] = React.useState<{ path: string; text: string } | null>(null);

  const all = React.useMemo(() => files.data ?? [], [files.data]);
  const { path, found, select } = useSelectedPath(all);
  const doc = found ? all.find((d) => d.path === path) : undefined;
  const file = useContextFile(repoId, doc?.path);

  // A draft belongs to one document; it never shows up on another one.
  const draft = draftState && draftState.path === doc?.path ? draftState.text : null;
  const dirty = draft !== null && draft !== file.data?.content;
  const discardDraft = React.useCallback(() => {
    setDraftState(null);
    save.reset();
  }, [save]);
  const saveDraft = () => {
    if (!doc || draft === null) return;
    const saved = { path: doc.path, text: draft };
    save.mutate(
      { path: saved.path, content: saved.text },
      // Clear only the draft that was saved: typing during the request keeps the newer text.
      {
        onSuccess: () =>
          setDraftState((cur) => (cur && cur.path === saved.path && cur.text === saved.text ? null : cur)),
      },
    );
  };
  const guard = useDraftGuard(dirty, discardDraft);
  // The last save's status belongs to the document it saved; another document shows none.
  const saveIsHere = save.variables?.path === doc?.path;

  const resyncProps = {
    phase: resync.phase,
    retryAfterS: resync.retryAfterS,
    onResync: () => guard.guard(resync.start),
  };

  const heading = (
    <h1 style={s.title} id="context-page-title">
      {t("page.heading")}
    </h1>
  );

  let body: React.ReactNode;
  if (files.isLoading) {
    body = (
      <div style={s.statePage}>
        {heading}
        <div style={s.skeletons}>
          <Skeleton height={36} />
          <Skeleton height={36} />
          <Skeleton height={36} />
        </div>
      </div>
    );
  } else if (files.isError) {
    body = (
      <div style={s.statePage}>
        {heading}
        <ErrorState body={t("loadError")} onRetry={() => void files.refetch()} />
      </div>
    );
  } else if (all.length === 0) {
    body = (
      <div style={s.statePage}>
        {heading}
        <EmptyState icon="Folder" title={t("empty.title")} body={t("empty.body")} />
        <ResyncControl {...resyncProps} />
      </div>
    );
  } else {
    body = (
      <div style={s.layout}>
        <DocPanel
          heading={heading}
          repoName={repoName}
          docs={filterDocs(all, filter)}
          selectedPath={path}
          filter={filter}
          onFilterChange={setFilter}
          onSelect={(next) => next !== path && guard.guard(() => select(next))}
          resync={resyncProps}
          footer={<ReaderFooter files={all.length} tokens={sumTokens(all)} lastSync={resync.lastSync} />}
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
            save={{
              onSave: saveDraft,
              isSaving: save.isPending,
              failed: saveIsHere && save.isError,
              saved: saveIsHere && save.isSuccess && !dirty,
            }}
          />
        ) : (
          <p style={s.notFound}>{t("reader.notFound")}</p>
        )}
      </div>
    );
  }

  return (
    <div style={s.page}>
      {body}
      {guard.confirmOpen && <DiscardConfirm onDiscard={guard.discard} onKeepEditing={guard.keepEditing} />}
    </div>
  );
}
