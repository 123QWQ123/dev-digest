/* TurnIntoEvalCase — "Turn into eval case" action of a triaged finding (SPEC-06 AC-3..5).
   The modal shows the server's preview of the case; nothing is saved until "Save case".
   After the save it offers "Run case" and shows that run's progress and result (S6/AC-58, AC-59). */
"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Button, Modal, Skeleton, Toggle } from "@devdigest/ui";
import { ApiError } from "@/lib/api-error";
import { useCreateEvalCaseFromFinding, useEvalCase, useEvalCasePreview, useRunEvalCase } from "@/lib/hooks/evals";
import { CaseCheckResult } from "@/components/evals/CaseCheckResult";
import { RunCaseControl } from "@/components/evals/RunCaseControl";
import { ownerBody, ownerKey, selectedOwner } from "./helpers";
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
  const tRun = useTranslations("eval.runCase");
  const preview = useEvalCasePreview(findingId);
  const save = useCreateEvalCaseFromFinding(findingId);
  const run = useRunEvalCase();
  // Off every time the dialog opens (it is mounted per open) and never remembered (S6/AC-59).
  const [runOnSave, setRunOnSave] = React.useState(false);
  // Owner choice (S7/AC-6): only offered when the review had skills; the agent (first option) is the default.
  const [chosenOwner, setChosenOwner] = React.useState<string | null>(null);
  const saved = save.isSuccess;
  const p = preview.data;
  const options = p?.owner_options ?? [];
  const owner = selectedOwner(options, chosenOwner);
  // The saved record (new, or the existing one of this finding) with its live check state.
  const savedCase = useEvalCase(save.data?.id).data ?? save.data;
  const startSave = () =>
    save.mutate(ownerBody(options, owner), {
      onSuccess: (record) => {
        if (runOnSave) run.mutate({ caseId: record.id });
      },
    });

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
            <Button kind="primary" disabled={!p || save.isPending} loading={save.isPending} onClick={startSave}>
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
        {!saved && options.length > 1 && (
          <div style={s.row}>
            <label htmlFor="eval-case-owner" style={s.label}>
              {t("owner")}
            </label>
            <select
              id="eval-case-owner"
              style={s.select}
              value={owner ? ownerKey(owner) : ""}
              onChange={(e) => setChosenOwner(e.target.value)}
              disabled={save.isPending}
            >
              {options.map((o) => (
                <option key={ownerKey(o)} value={ownerKey(o)}>
                  {t(o.kind === "skill" ? "ownerSkill" : "ownerAgent", { name: o.name })}
                </option>
              ))}
            </select>
          </div>
        )}
        {!saved && p && (
          <div style={s.runOnSave}>
            <Toggle on={runOnSave} onChange={setRunOnSave} ariaLabel={tRun("runOnSave")} />
            <span>{tRun("runOnSave")}</span>
          </div>
        )}
        <div role="status">{saved ? t(save.data?.owner_kind === "skill" ? "savedSkill" : "saved") : null}</div>
        {savedCase && (
          <div style={s.runBlock}>
            <CaseCheckResult result={savedCase.last_result} kind={savedCase.kind} />
            <RunCaseControl
              caseId={savedCase.id}
              caseName={savedCase.name}
              running={savedCase.check_running}
              label={tRun("runCase")}
            />
          </div>
        )}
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
