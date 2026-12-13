/* CaseEditModal — edit name, kind, file, line range and notes of an eval case (AC-7). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Modal, TextInput } from "@devdigest/ui";
import type { EvalCaseKind, EvalCaseRecord } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { useUpdateEvalCase } from "@/lib/hooks/evals";
import { s } from "./styles";

const KINDS: readonly EvalCaseKind[] = ["must_find", "must_not_flag"];

export function CaseEditModal({ evalCase, onClose }: { evalCase: EvalCaseRecord; onClose: () => void }) {
  const t = useTranslations("eval.evalsTab.edit");
  const update = useUpdateEvalCase();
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
      { onSuccess: onClose },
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
