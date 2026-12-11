"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Icon, Toggle } from "@devdigest/ui";
import { DocTypeBadge } from "@/components/project-context/DocTypeBadge";
import { splitPath, type AttachRowModel } from "../../helpers";
import { s } from "../../styles";

export interface AttachRowDnd {
  canDrag: boolean;
  dragging: boolean;
  dropTarget: boolean;
  onDragStart: () => void;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: () => void;
  onDragEnd: () => void;
}

/** One document row: drag grip, switch (named by path), name over folder, type, tokens, position, reorder, Preview. */
export function AttachRow({
  row,
  index,
  attachedCount,
  dnd,
  onToggle,
  onMove,
  onPreview,
}: {
  row: AttachRowModel;
  /** Index within the attached block (-1 when not attached). */
  index: number;
  attachedCount: number;
  dnd: AttachRowDnd;
  onToggle: () => void;
  onMove: (toIndex: number) => void;
  onPreview: () => void;
}) {
  const t = useTranslations("context");
  const { dir, name } = splitPath(row.path);
  const { canDrag } = dnd;
  return (
    <div
      role="listitem"
      draggable={canDrag}
      onDragStart={(e) => {
        dnd.onDragStart();
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (!canDrag) return;
        e.preventDefault();
        dnd.onDragOver();
      }}
      onDragLeave={dnd.onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        dnd.onDrop();
      }}
      onDragEnd={dnd.onDragEnd}
      style={s.row(row.attached, dnd.dragging, dnd.dropTarget)}
    >
      <span style={s.grip(canDrag)} aria-label={t("attach.dragHandle", { path: row.path })}>
        <Icon.Menu size={14} />
      </span>
      <Toggle on={row.attached} onChange={onToggle} size={14} ariaLabel={row.path} />
      <span style={s.pathWrap}>
        <span style={s.name}>{name}</span>
        {dir && (
          <span className="mono" style={s.dir}>
            {dir.replace(/\/$/, "")}
          </span>
        )}
      </span>
      {row.missing ? (
        <>
          <Badge color="var(--warn)" icon="AlertTriangle">
            {t("attach.missing")}
          </Badge>
          <button type="button" style={s.textBtn} aria-label={t("attach.removeFor", { path: row.path })} onClick={onToggle}>
            {t("attach.remove")}
          </button>
        </>
      ) : (
        <>
          {row.type && <DocTypeBadge type={row.type} />}
          <span style={s.tokens}>{t("tokens", { count: row.tokens })}</span>
          {row.attached && index >= 0 && <span style={s.position}>#{index + 1}</span>}
          <div style={{ ...s.arrows, visibility: canDrag ? "visible" : "hidden" }}>
            <button
              type="button"
              style={s.arrowBtn}
              aria-label={t("attach.moveUp", { path: row.path })}
              disabled={!canDrag || index === 0}
              onClick={() => onMove(index - 1)}
            >
              <Icon.ChevronDown size={12} style={{ transform: "rotate(180deg)" }} />
            </button>
            <button
              type="button"
              style={s.arrowBtn}
              aria-label={t("attach.moveDown", { path: row.path })}
              disabled={!canDrag || index === attachedCount - 1}
              onClick={() => onMove(index + 1)}
            >
              <Icon.ChevronDown size={12} />
            </button>
          </div>
          <button type="button" style={s.previewBtn} aria-label={t("preview.buttonFor", { path: row.path })} onClick={onPreview}>
            {t("preview.button")}
          </button>
        </>
      )}
    </div>
  );
}
