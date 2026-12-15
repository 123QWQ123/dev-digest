/* CaseList — the owner's eval cases: last-run state, expected vs got, run one case, edit / delete / confirm a draft
   (SPEC-06 AC-6, AC-7, AC-29, S6/AC-49..AC-61). The list reflects a change only after the server accepted it. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button } from "@devdigest/ui";
import type { EvalCaseRecord } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { useDeleteEvalCase, useUpdateEvalCase } from "@/lib/hooks/evals";
import { CaseEditModal } from "../CaseEditModal";
import { CaseCheckResult } from "../CaseCheckResult";
import { RunCaseControl } from "../RunCaseControl";
import { caseState, expectedFindings, passingCount, severityCategory, type CaseState } from "../case-helpers";
import { s } from "./styles";

const STATE_COLOR: Record<CaseState, string> = {
  pass: "var(--success, #2e9d6a)",
  fail: "var(--danger, #e5484d)",
  never: "var(--text-secondary)",
  draft: "var(--warning, #c98a1a)",
};

export function CaseList({ cases, hostAgentId }: { cases: readonly EvalCaseRecord[]; hostAgentId?: string }) {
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
          // A single-case result is shown as its own line (S6/AC-51); a full-run result stays "expected · got" in the meta.
          const check = c.last_result?.source === "check" ? c.last_result : null;
          return (
            <li key={c.id} style={s.row}>
              <div style={s.main}>
                <span style={s.name}>
                  {c.name}
                  <Badge color={STATE_COLOR[state]}>{t(`state.${state}`)}</Badge>
                  {c.last_result?.no_repo_context && <Badge color="var(--text-secondary)">{t("noRepoContext")}</Badge>}
                </span>
                <span style={s.meta}>
                  {!check && t("expected", { count: expectedFindings(c.kind) })}
                  {!check && got != null && ` · ${t("got", { count: got })}`}
                  {sevCat && `${check ? "" : " · "}${sevCat}`}
                  {`${check && !sevCat ? "" : " · "}${c.file}:${c.start_line}–${c.end_line}`}
                </span>
                {check && <CaseCheckResult result={check} kind={c.kind} />}
                {!check && c.last_result?.error && <span style={s.error}>{c.last_result.error}</span>}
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
                    <RunCaseControl caseId={c.id} caseName={c.name} running={c.check_running} hostAgentId={hostAgentId} />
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
      {editing && <CaseEditModal evalCase={editing} hostAgentId={hostAgentId} onClose={() => setEditing(null)} />}
    </div>
  );
}
