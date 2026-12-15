/* TurnIntoEvalCase — "Turn into eval case" action of a triaged finding (SPEC-06 AC-3..5).
   The modal shows the server's preview of the case; nothing is saved until "Save case". */
"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Button, Modal, Skeleton } from "@devdigest/ui";
import { ApiError } from "@/lib/api-error";
import { useCreateEvalCaseFromFinding, useEvalCasePreview } from "@/lib/hooks/evals";
import { s } from "./styles";

export function TurnIntoEvalCase({ findingId }: { findingId: string }) {
  const t = useTranslations("eval.turnIntoCase");
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button kind="ghost" size="sm" icon="Plus" onClick={() => setOpen(true)}>
        {t("action")}
      </Button>
      {/* Mounted only while open: no request before the user asks. Portalled to <body>: the finding card
          is a containing block for position:fixed, so an inline modal renders inside the card. */}
      {open && createPortal(<PreviewModal findingId={findingId} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** Server texts for 404/409 are fixed sentences; anything else gets the generic one. */
function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function PreviewModal({ findingId, onClose }: { findingId: string; onClose: () => void }) {
  const t = useTranslations("eval.turnIntoCase");
  const preview = useEvalCasePreview(findingId);
  const save = useCreateEvalCaseFromFinding(findingId);
  const saved = save.isSuccess;
  const p = preview.data;

  return (
    <Modal
      width={640}
      title={t("title")}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          <Button kind="ghost" onClick={onClose}>
            {saved ? t("close") : t("cancel")}
          </Button>
          {!saved && (
            <Button kind="primary" disabled={!p || save.isPending} loading={save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? t("saving") : t("save")}
            </Button>
          )}
        </div>
      }
    >
      <div style={s.body}>
        {preview.isLoading && <Skeleton height={140} />}
        {preview.isError && (
          <div role="alert" style={s.error}>
            <span>{errorText(preview.error, t("loadError"))}</span>
            <Button size="sm" onClick={() => void preview.refetch()}>
              {t("retry")}
            </Button>
          </div>
        )}
        {p && (
          <>
            <Field label={t("name")} value={p.name} />
            <Field label={t("kind")} value={t(`kinds.${p.kind}`)} />
            <Field label={t("status")} value={t(`statuses.${p.status}`)} />
            <Field label={t("file")} value={p.file} />
            <Field label={t("lines")} value={`${p.start_line}–${p.end_line}`} />
            <Field label={t("severityCategory")} value={[p.severity, p.category].filter(Boolean).join(" · ") || "—"} />
            <div>
              <div style={s.label}>{t("diffExcerpt")}</div>
              <pre className="mono" style={s.diff} tabIndex={0} aria-label={t("diffExcerpt")}>
                {p.diff_excerpt}
              </pre>
            </div>
          </>
        )}
        {save.isError && (
          <div role="alert" style={s.error}>
            {errorText(save.error, t("saveError"))}
          </div>
        )}
        <div role="status">{saved ? t("saved") : null}</div>
      </div>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div style={s.row}>
      <span style={s.label}>{label}</span>
      <span style={s.value}>{value}</span>
    </div>
  );
}
