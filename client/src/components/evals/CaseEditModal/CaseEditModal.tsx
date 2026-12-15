/* CaseEditModal — Case Editor (edit): name, kind, file, line range and notes of an eval case (AC-7), its last result
   line and a "Run case" action (S6/AC-60), and the "Run on save" switch (S6/AC-59). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Modal, TextInput, Toggle } from "@devdigest/ui";
import type { EvalCaseKind, EvalCaseRecord } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { useEvalCase, useRunEvalCase, useUpdateEvalCase } from "@/lib/hooks/evals";
import { CaseCheckResult } from "../CaseCheckResult";
import { RunCaseControl } from "../RunCaseControl";
import { s } from "./styles";

const KINDS: readonly EvalCaseKind[] = ["must_find", "must_not_flag"];

export function CaseEditModal({
  evalCase,
  hostAgentId,
  onClose,
}: {
  evalCase: EvalCaseRecord;
  /** Skill cases: the host agent selected on the tab, passed to every run of this case. */
  hostAgentId?: string;
  onClose: () => void;
}) {
  const t = useTranslations("eval.evalsTab.edit");
  const tRun = useTranslations("eval.runCase");
  const update = useUpdateEvalCase();
  const run = useRunEvalCase();
  // Live record: the result line and the running state follow the case's check (S6/AC-50, AC-51).
  const live = useEvalCase(evalCase.id).data ?? evalCase;
  // Never remembered: the modal is mounted per open, so the switch starts off every time (S6/AC-59).
  const [runOnSave, setRunOnSave] = React.useState(false);
  const [name, setName] = React.useState(evalCase.name);
  const [kind, setKind] = React.useState<EvalCaseKind>(evalCase.kind);
  const [file, setFile] = React.useState(evalCase.file);
  const [start, setStart] = React.useState(String(evalCase.start_line));
  const [end, setEnd] = React.useState(String(evalCase.end_line));
  const [notes, setNotes] = React.useState(evalCase.notes ?? "");

  const startN = Number(start);
  const endN = Number(end);
  const valid =
    name.trim() !== "" &&
    file.trim() !== "" &&
    Number.isInteger(startN) &&
    Number.isInteger(endN) &&
    startN >= 1 &&
    endN >= startN;

  const submit = () =>
    update.mutate(
      {
        id: evalCase.id,
        patch: { name, kind, file, start_line: startN, end_line: endN, notes: notes.trim() === "" ? null : notes },
      },
      {
        onSuccess: () => {
          if (runOnSave) run.mutate({ caseId: evalCase.id, hostAgentId });
          onClose();
        },
      },
    );

  return (
    <Modal
      width={560}
      title={t("title")}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          <Button kind="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button kind="primary" disabled={!valid || update.isPending} loading={update.isPending} onClick={submit}>
            {update.isPending ? t("saving") : t("save")}
          </Button>
        </div>
      }
    >
      <div style={s.form}>
        <div style={s.result}>
          <CaseCheckResult result={live.last_result} kind={live.kind} />
          <RunCaseControl
            caseId={evalCase.id}
            caseName={evalCase.name}
            running={live.check_running}
            hostAgentId={hostAgentId}
            label={tRun("runCase")}
          />
        </div>
        <TextInput value={name} onChange={setName} aria-label={t("name")} placeholder={t("name")} />
        <select
          style={s.select}
          aria-label={t("kind")}
          value={kind}
          onChange={(e) => setKind(e.target.value as EvalCaseKind)}
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`kinds.${k}`)}
            </option>
          ))}
        </select>
        <TextInput value={file} onChange={setFile} aria-label={t("file")} placeholder={t("file")} mono />
        <div style={s.lines}>
          <TextInput value={start} onChange={setStart} aria-label={t("startLine")} placeholder={t("startLine")} type="number" />
          <TextInput value={end} onChange={setEnd} aria-label={t("endLine")} placeholder={t("endLine")} type="number" />
        </div>
        <TextInput value={notes} onChange={setNotes} aria-label={t("notes")} placeholder={t("notes")} />
        <div style={s.runOnSave}>
          <Toggle on={runOnSave} onChange={setRunOnSave} ariaLabel={tRun("runOnSave")} />
          <span>{tRun("runOnSave")}</span>
        </div>
        {!valid && <div style={s.error}>{t("invalid")}</div>}
        {update.isError && (
          <div role="alert" style={s.error}>
            {update.error instanceof ApiError ? update.error.message : t("saveError")}
          </div>
        )}
      </div>
    </Modal>
  );
}
