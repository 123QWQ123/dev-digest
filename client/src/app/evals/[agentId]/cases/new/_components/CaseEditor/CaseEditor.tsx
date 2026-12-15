/* CaseEditor — create a confirmed eval case by hand (SPEC-06 AC-8, AC-9).
   The server is the source of truth for validation: its 400 field errors are shown next to each field,
   the typed values are kept and focus moves to the first invalid field. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, TextInput } from "@devdigest/ui";
import type { EvalCaseFieldErrors, EvalCaseKind } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { useCreateEvalCase } from "@/lib/hooks/evals";
import { FIELD_ELEMENT, FIELD_ORDER, fieldErrorsOf, parseDiffPaths } from "./helpers";
import { s } from "./styles";

const KINDS: readonly EvalCaseKind[] = ["must_find", "must_not_flag"];

export function CaseEditor({
  agentId,
  onSaved,
  onCancel,
}: {
  agentId: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("eval.caseForm");
  const create = useCreateEvalCase(agentId);
  const [name, setName] = React.useState("");
  const [diff, setDiff] = React.useState("");
  const [kind, setKind] = React.useState<EvalCaseKind>("must_find");
  const [file, setFile] = React.useState("");
  const [start, setStart] = React.useState("1");
  const [end, setEnd] = React.useState("1");
  const [notes, setNotes] = React.useState("");
  const [errors, setErrors] = React.useState<EvalCaseFieldErrors>({});
  const [attempt, setAttempt] = React.useState(0);
  const paths = React.useMemo(() => parseDiffPaths(diff), [diff]);

  React.useEffect(() => {
    // Focus moves only after a failed submit, to the first invalid field (ux-states-a11y).
    const first = FIELD_ORDER.find((f) => errors[f]);
    if (first) document.getElementById(FIELD_ELEMENT[first])?.focus();
  }, [errors, attempt]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    create.mutate(
      {
        name,
        diff,
        kind,
        file,
        start_line: Number(start),
        end_line: Number(end),
        notes: notes.trim() === "" ? null : notes,
      },
      {
        onSuccess: onSaved,
        onError: (err) => {
          if (err instanceof ApiError && err.status === 400) {
            setErrors(fieldErrorsOf(err.details));
            setAttempt((n) => n + 1);
          }
        },
      },
    );
  };

  const generic =
    create.error && !FIELD_ORDER.some((f) => errors[f])
      ? create.error instanceof ApiError
        ? create.error.message
        : t("saveError")
      : null;
  const described = (f: keyof EvalCaseFieldErrors) => (errors[f] ? { "aria-describedby": `case-${f}-error`, "aria-invalid": true } : {});

  return (
    <form style={s.form} onSubmit={submit} noValidate>
      <div>
        <label htmlFor="case-name" style={s.label}>{t("name")}</label>
        <TextInput id="case-name" value={name} onChange={setName} {...described("name")} />
        <FieldError field="name" message={errors.name} />
      </div>
      <div>
        <label htmlFor="case-diff" style={s.label}>{t("diff")}</label>
        <textarea
          id="case-diff"
          className="mono"
          style={s.textarea}
          value={diff}
          onChange={(e) => setDiff(e.target.value)}
          {...described("diff")}
        />
        <FieldError field="diff" message={errors.diff} />
      </div>
      <div style={s.row}>
        <div>
          <label htmlFor="case-kind" style={s.label}>{t("kind")}</label>
          <select id="case-kind" style={s.select} value={kind} onChange={(e) => setKind(e.target.value as EvalCaseKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kinds.${k}`)}
              </option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <label htmlFor="case-file" style={s.label}>{t("file")}</label>
          <TextInput id="case-file" mono value={file} onChange={setFile} list="case-file-paths" {...described("file")} />
          <datalist id="case-file-paths">
            {paths.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          {paths.length > 0 && <div style={s.hint}>{t("fileHint")}</div>}
          <FieldError field="file" message={errors.file} />
        </div>
      </div>
      <div style={s.row}>
        <div>
          <label htmlFor="case-start" style={s.label}>{t("startLine")}</label>
          <TextInput id="case-start" type="number" min={1} value={start} onChange={setStart} {...described("lines")} />
        </div>
        <div>
          <label htmlFor="case-end" style={s.label}>{t("endLine")}</label>
          <TextInput id="case-end" type="number" min={1} value={end} onChange={setEnd} {...described("lines")} />
        </div>
      </div>
      <FieldError field="lines" message={errors.lines} />
      <div>
        <label htmlFor="case-notes" style={s.label}>{t("notes")}</label>
        <TextInput id="case-notes" value={notes} onChange={setNotes} />
      </div>
      {generic && (
        <div role="alert" style={s.error}>
          {generic}
        </div>
      )}
      <div style={s.actions}>
        <Button kind="primary" type="submit" disabled={create.isPending} loading={create.isPending}>
          {create.isPending ? t("saving") : t("save")}
        </Button>
        <Button kind="ghost" type="button" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

/** The error line under a field; `aria-describedby` on the field points at its id. */
function FieldError({ field, message }: { field: keyof EvalCaseFieldErrors; message: string | undefined }) {
  if (!message) return null;
  return (
    <div id={`case-${field}-error`} role="alert" style={s.error}>
      {message}
    </div>
  );
}
