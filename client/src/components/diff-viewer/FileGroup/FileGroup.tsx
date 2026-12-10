/* FileGroup — one role group of the Smart Diff: a sticky header (role, hint, file
   count, `● N` files with findings, collapse/expand-all-files button) and, when open,
   its FileCards. Empty groups render the header only. A group whose role starts
   collapsed (docs, boilerplate) opens by itself while it has files with findings,
   until the user toggles it. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { PrFile, SmartDiffRole } from "@devdigest/shared";
import type { DiffCommentApi } from "../comments";
import type { DiffFindingsApi } from "../findings";
import type { DiffTarget } from "../helpers";
import { chevronFor } from "../styles";
import { FileCard } from "../FileCard";
import { ROLE_META } from "./constants";
import { gs } from "./styles";

export function FileGroup({
  role,
  files,
  findingFiles,
  reviewRan,
  commenting,
  findings,
  target = null,
  onTargetDismiss,
}: {
  role: SmartDiffRole;
  files: PrFile[];
  /** Files in this group with counted findings; shown only after a review ran. */
  findingFiles: number | null;
  reviewRan: boolean;
  commenting?: DiffCommentApi;
  findings?: DiffFindingsApi;
  /** Open (and keep open) while it holds the PR Brief target file. */
  target?: DiffTarget | null;
  onTargetDismiss?: () => void;
}) {
  const t = useTranslations("prReview");
  const meta = ROLE_META[role];
  const hasFindings = (findingFiles ?? 0) > 0;
  // null = follow the default (role default, or open when it has findings); set once the user toggles.
  const [userOpen, setUserOpen] = React.useState<boolean | null>(null);
  const holdsTarget = !!target && files.some((f) => f.path === target.file);
  const open = holdsTarget || (userOpen ?? (meta.defaultOpen || hasFindings));
  // Collapse/expand every FileCard of the group at once; `nonce` re-fires the same command.
  const [filesCommand, setFilesCommand] = React.useState<{ open: boolean; nonce: number } | null>(null);
  const empty = files.length === 0;
  // Like the prototype: only groups with findings get `● N`.
  const showCounter = reviewRan && !empty && hasFindings;
  const nextFilesOpen = !(filesCommand?.open ?? true);

  return (
    <section style={gs.group} aria-label={t(meta.labelKey)}>
      <div
        data-testid={`group-header-${role}`}
        style={gs.header(!empty, empty)}
        onClick={
          empty
            ? undefined
            : () => {
                onTargetDismiss?.();
                setUserOpen(!open);
              }
        }
      >
        {!empty && <Icon.ChevronRight size={13} style={chevronFor(open)} />}
        <span style={gs.chip(meta.color)} />
        <span style={gs.label}>{t(meta.labelKey)}</span>
        <span style={gs.hint}>{t(meta.hintKey)}</span>
        <span className="tnum" style={gs.count}>
          {t("smartDiff.filesCount", { count: files.length })}
        </span>
        {showCounter && (
          <span
            className="tnum"
            style={gs.findingCount}
            aria-label={t("smartDiff.filesWithFindings", { count: findingFiles })}
          >
            {`● ${findingFiles}`}
          </span>
        )}
        {!empty && (
          <button
            type="button"
            style={gs.filesToggle}
            title={t(nextFilesOpen ? "smartDiff.expandFiles" : "smartDiff.collapseFiles")}
            aria-label={t(nextFilesOpen ? "smartDiff.expandFiles" : "smartDiff.collapseFiles")}
            onClick={(e) => {
              e.stopPropagation(); // don't toggle the group itself
              onTargetDismiss?.();
              setUserOpen(true);
              setFilesCommand((c) => ({ open: nextFilesOpen, nonce: (c?.nonce ?? 0) + 1 }));
            }}
          >
            <Icon.ChevronsUpDown size={13} />
          </button>
        )}
      </div>
      {open && !empty && (
        <div style={gs.body}>
          {files.map((f) => (
            <FileCard
              key={f.path}
              file={f}
              commenting={commenting}
              findings={findings}
              openCommand={filesCommand}
              target={target}
              onTargetDismiss={onTargetDismiss}
            />
          ))}
        </div>
      )}
    </section>
  );
}
