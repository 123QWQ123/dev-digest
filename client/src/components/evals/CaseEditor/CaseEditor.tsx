/* CaseEditor — create a confirmed eval case by hand (SPEC-06 AC-8, AC-9), optionally running it on save (S6/AC-59).
   The server is the source of truth for validation: its 400 field errors are shown next to each field,
   the typed values are kept and focus moves to the first invalid field. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, TextInput, Toggle } from "@devdigest/ui";
import type { EvalCaseFieldErrors, EvalCaseKind } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { useCreateEvalCase, useCreateSkillEvalCase, useRunEvalCase } from "@/lib/hooks/evals";
import { FIELD_ELEMENT, FIELD_ORDER, INITIAL_CASE_EDITOR } from "./constants";
import {
  caseCreateBody,
  caseEditorReducer,
  describedBy,
  fieldErrorsOf,
  genericError,
  parseDiffPaths,
  type CaseFormValues,
} from "./helpers";
import { s } from "./styles";

const KINDS: readonly EvalCaseKind[] = ["must_find", "must_not_flag"];

export function CaseEditor({
  owner,
  onSaved,
  onCancel,
}: {
  /** Whose case this is: an agent, or a skill (S7/AC-3). */
  owner: { kind: "agent" | "skill"; id: string };
  onSaved: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("eval.caseForm");
  const tRun = useTranslations("eval.runCase");
  // Both hooks are cheap until `mutate`; the owner kind picks which one saves.
  const createForAgent = useCreateEvalCase(owner.id);
  const createForSkill = useCreateSkillEvalCase(owner.id);
  const create = owner.kind === "skill" ? createForSkill : createForAgent;
  const run = useRunEvalCase();
  // Off on every mount, never persisted (S6/AC-59).
  const [runOnSave, setRunOnSave] = React.useState(false);
  const [{ values: v, errors, attempt }, dispatch] = React.useReducer(caseEditorReducer, INITIAL_CASE_EDITOR);
  const edit = (values: Partial<CaseFormValues>) => dispatch({ type: "edit", values });
  const paths = React.useMemo(() => parseDiffPaths(v.diff), [v.diff]);

  React.useEffect(() => {
    // Focus moves only after a failed submit, to the first invalid field (ux-states-a11y).
    const first = FIELD_ORDER.find((f) => errors[f]);
    if (first) document.getElementById(FIELD_ELEMENT[first])?.focus();
  }, [errors, attempt]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({ type: "submit" });
    create.mutate(caseCreateBody(v), {
      onSuccess: (saved) => {
        if (runOnSave) run.mutate({ caseId: saved.id });
        onSaved();
      },
      onError: (err) => {
        if (err instanceof ApiError && err.status === 400) {
          dispatch({ type: "rejected", errors: fieldErrorsOf(err.details) });
        }
      },
    });
  };

  const generic = genericError(create.error, errors, t("saveError"));
  const described = (f: keyof EvalCaseFieldErrors) => describedBy(errors, f);

  return (
    <form style={s.form} onSubmit={submit} noValidate>
      <div>
        <label htmlFor="case-name" style={s.label}>{t("name")}</label>
        <TextInput id="case-name" value={v.name} onChange={(name) => edit({ name })} {...described("name")} />
        <FieldError field="name" message={errors.name} />
      </div>
      <div>
        <label htmlFor="case-diff" style={s.label}>{t("diff")}</label>
        <textarea
          id="case-diff"
          className="mono"
          style={s.textarea}
          value={v.diff}
          onChange={(e) => edit({ diff: e.target.value })}
          {...described("diff")}
        />
        <FieldError field="diff" message={errors.diff} />
      </div>
      <div style={s.row}>
        <div>
          <label htmlFor="case-kind" style={s.label}>{t("kind")}</label>
          <select id="case-kind" style={s.select} value={v.kind} onChange={(e) => edit({ kind: e.target.value as EvalCaseKind })}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kinds.${k}`)}
              </option>
            ))}
          </select>
        </div>
        <div style={s.field}>
          <label htmlFor="case-file" style={s.label}>{t("file")}</label>
          <TextInput id="case-file" mono value={v.file} onChange={(file) => edit({ file })} list="case-file-paths" {...described("file")} />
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
          <TextInput id="case-start" type="number" min={1} value={v.start} onChange={(start) => edit({ start })} {...described("lines")} />
        </div>
        <div>
          <label htmlFor="case-end" style={s.label}>{t("endLine")}</label>
          <TextInput id="case-end" type="number" min={1} value={v.end} onChange={(end) => edit({ end })} {...described("lines")} />
        </div>
      </div>
      <FieldError field="lines" message={errors.lines} />
      <div>
        <label htmlFor="case-notes" style={s.label}>{t("notes")}</label>
        <TextInput id="case-notes" value={v.notes} onChange={(notes) => edit({ notes })} />
      </div>
      <div style={s.runOnSave}>
        {/* The kit's Toggle is a <button> without type, which would submit this form: stop the default on the way up. */}
        <span onClick={(e) => e.preventDefault()}>
          <Toggle on={runOnSave} onChange={setRunOnSave} ariaLabel={tRun("runOnSave")} />
        </span>
        <span>{tRun("runOnSave")}</span>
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
