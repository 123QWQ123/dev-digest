/* CaseList — the agent's eval cases: last-run state, expected vs got, edit / delete / confirm a draft
   (SPEC-06 AC-6, AC-7, AC-29). The list reflects a change only after the server accepted it. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button } from "@devdigest/ui";
import type { EvalCaseRecord } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { useDeleteEvalCase, useUpdateEvalCase } from "@/lib/hooks/evals";
import { CaseEditModal } from "./_components/CaseEditModal";
import { caseState, expectedFindings, passingCount, severityCategory, type CaseState } from "../../helpers";
import { s } from "./styles";

const STATE_COLOR: Record<CaseState, string> = {
  pass: "var(--success, #2e9d6a)",
  fail: "var(--danger, #e5484d)",
  never: "var(--text-secondary)",
  draft: "var(--warning, #c98a1a)",
};

export function CaseList({ cases }: { cases: readonly EvalCaseRecord[] }) {
  const t = useTranslations("eval.evalsTab");
  const update = useUpdateEvalCase();
  const remove = useDeleteEvalCase();
  const [editing, setEditing] = React.useState<EvalCaseRecord | null>(null);
  const [confirmingId, setConfirmingId] = React.useState<string | null>(null);
  const { passed, total } = passingCount(cases);
  const failure = update.error ?? remove.error;

  return (
    <div>
      <div style={s.counter} aria-live="polite">
        {t("passing", { passed, total })}
      </div>
      <ul style={s.list}>
        {cases.map((c) => {
          const state = caseState(c);
          const sevCat = severityCategory(c);
          const got = c.last_result?.got_findings;
          return (
            <li key={c.id} style={s.row}>
              <div style={s.main}>
                <span style={s.name}>
                  {c.name}
                  <Badge color={STATE_COLOR[state]}>{t(`state.${state}`)}</Badge>
                  {c.last_result?.no_repo_context && <Badge color="var(--text-secondary)">{t("noRepoContext")}</Badge>}
                </span>
                <span style={s.meta}>
                  {t("expected", { count: expectedFindings(c.kind) })}
                  {got != null && ` · ${t("got", { count: got })}`}
                  {sevCat && ` · ${sevCat}`}
                  {` · ${c.file}:${c.start_line}–${c.end_line}`}
                </span>
                {c.last_result?.error && <span style={s.error}>{c.last_result.error}</span>}
              </div>
              <div style={s.actions}>
                {confirmingId === c.id ? (
                  <>
                    <span>{t("deleteConfirm", { name: c.name })}</span>
                    <Button
                      kind="danger"
                      size="sm"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(c.id, { onSuccess: () => setConfirmingId(null) })}
                    >
                      {t("deleteYes")}
                    </Button>
                    <Button kind="ghost" size="sm" onClick={() => setConfirmingId(null)}>
                      {t("cancel")}
                    </Button>
                  </>
                ) : (
                  <>
                    {c.status === "draft" && (
                      <Button
                        kind="secondary"
                        size="sm"
                        icon="Check"
                        aria-label={t("confirmNamed", { name: c.name })}
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: c.id, patch: { status: "confirmed" } })}
                      >
                        {t("confirmDraft")}
                      </Button>
                    )}
                    <Button kind="ghost" size="sm" icon="Edit" aria-label={t("editNamed", { name: c.name })} onClick={() => setEditing(c)}>
                      {t("editAction")}
                    </Button>
                    <Button kind="ghost" size="sm" icon="Trash" aria-label={t("deleteNamed", { name: c.name })} onClick={() => setConfirmingId(c.id)}>
                      {t("delete")}
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {failure && (
        <div role="alert" style={s.error}>
          {failure instanceof ApiError ? failure.message : t("changeError")}
        </div>
      )}
      {editing && <CaseEditModal evalCase={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
