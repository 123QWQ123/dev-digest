/* ContextAttachTab — attach / order repo documents for one agent or skill, for the
   repo selected in the shell. Every change is saved at once (optimistic, rolled back
   on failure). Shared by the agent editor and the skill detail (two routes → components/). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { useContextAttachments, useContextFiles, useSetContextAttachments } from "@/lib/hooks/context";
import { useActiveRepo } from "@/lib/repo-context";
import type { ContextOwnerKind } from "@/lib/types";
import { DocPreviewModal } from "../DocPreviewModal";
import { AttachRow } from "./_components/AttachRow";
import { SKELETON_ROWS } from "./constants";
import {
  attachedPaths,
  buildRows,
  droppedPaths,
  matchesFilter,
  move,
  optimisticSet,
  sumTokens,
  toggle,
} from "./helpers";
import { s } from "./styles";

export function ContextAttachTab({
  ownerKind,
  ownerId,
  variant,
}: {
  ownerKind: ContextOwnerKind;
  ownerId: string;
  variant: "agent" | "skill";
}) {
  const t = useTranslations("context");
  const { repoId } = useActiveRepo();
  const files = useContextFiles(repoId);
  const set = useContextAttachments(repoId, ownerKind, ownerId);
  const save = useSetContextAttachments(repoId, ownerKind, ownerId);
  const [filter, setFilter] = React.useState("");
  const [preview, setPreview] = React.useState<{ path: string; tokens: number } | null>(null);
  const [dragPath, setDragPath] = React.useState<string | null>(null);
  const [overPath, setOverPath] = React.useState<string | null>(null);

  if (!repoId) return <EmptyState icon="Folder" title={t("noRepo")} />;
  if (files.isLoading || set.isLoading) {
    return (
      <div style={s.wrap}>
        <Skeleton height={24} width={200} />
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <Skeleton key={i} height={36} />
        ))}
      </div>
    );
  }
  if (files.isError || set.isError || !files.data || !set.data) {
    return (
      <ErrorState
        body={t("loadError")}
        onRetry={() => {
          files.refetch();
          set.refetch();
        }}
      />
    );
  }

  const current = set.data;
  const rows = buildRows(files.data, current.items);
  const paths = attachedPaths(rows);
  const reorderable = filter.trim() === "";
  const visible = rows.filter((r) => matchesFilter(r.path, filter));
  const firstUnattached = visible.findIndex((r) => !r.attached);
  const dropped = droppedPaths(current.effective);

  // The failed save is rolled back by the hook; `save.isError` drives the message.
  const commit = (next: string[]) => save.mutate({ paths: next, optimistic: optimisticSet(current, next, rows) });

  if (rows.length === 0) {
    return <EmptyState icon="Folder" title={t("empty.title")} body={t("empty.body")} />;
  }

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <h2 style={s.h2}>{t("attach.title")}</h2>
        <span role="status" aria-live="polite">
          <Badge color="var(--accent)" bg="var(--accent-bg)">
            {t("attach.count", { attached: paths.length, total: files.data.length })}
          </Badge>
        </span>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t("filterPlaceholder")}
          aria-label={t("filterPlaceholder")}
          style={s.filter}
        />
      </div>
      <p style={s.hint}>{t("attach.hint")}</p>

      {dropped.length > 0 && (
        <p role="status" style={s.warning}>
          {t("attach.budgetWarning", { budget: current.budget, paths: dropped.join(", ") })}
        </p>
      )}
      {save.isError && (
        <p role="alert" style={s.saveError}>
          {t("attach.saveError")}
        </p>
      )}

      {visible.length === 0 && <p style={s.hint}>{t("noMatch")}</p>}
      <div style={s.list} role="list">
        {visible.map((row, i) => {
          const index = paths.indexOf(row.path);
          return (
            <React.Fragment key={row.path}>
              {i === firstUnattached && i > 0 && <div style={s.divider} />}
              <AttachRow
                row={row}
                index={index}
                attachedCount={paths.length}
                dnd={{
                  canDrag: row.attached && reorderable,
                  dragging: dragPath === row.path,
                  dropTarget: overPath === row.path,
                  onDragStart: () => setDragPath(row.path),
                  onDragOver: () => dragPath && setOverPath(row.path),
                  onDragLeave: () => setOverPath((cur) => (cur === row.path ? null : cur)),
                  onDrop: () => {
                    if (dragPath && dragPath !== row.path && row.attached && reorderable) {
                      commit(move(paths, dragPath, index));
                    }
                    setDragPath(null);
                    setOverPath(null);
                  },
                  onDragEnd: () => {
                    setDragPath(null);
                    setOverPath(null);
                  },
                }}
                onToggle={() => commit(toggle(paths, row.path))}
                onMove={(to) => commit(move(paths, row.path, to))}
                onPreview={() => setPreview({ path: row.path, tokens: row.tokens })}
              />
            </React.Fragment>
          );
        })}
      </div>

      <p style={s.footer} role="status" aria-live="polite">
        {t("attach.total", { count: sumTokens(rows) })}
      </p>

      {variant === "skill" && (
        <div style={s.serializes}>
          <div style={s.serializesTitle}>{t("attach.serializesAs")}</div>
          <pre className="mono" style={s.serializesBlock}>
            {[t("attach.serializesHeading"), ...rows.filter((r) => r.attached && !r.missing).map((r) => r.path)].join("\n")}
          </pre>
        </div>
      )}

      {preview && (
        <DocPreviewModal repoId={repoId} path={preview.path} tokens={preview.tokens} onClose={() => setPreview(null)} />
      )}
    </div>
  );
}
