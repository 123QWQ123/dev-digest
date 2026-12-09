"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, ErrorState, Skeleton } from "@devdigest/ui";
import { useSettings, useUpdateSettings } from "@/lib/hooks/core";
import { PROJECT_CONTEXT_BUDGET_DEFAULT, PROJECT_CONTEXT_BUDGET_MAX } from "@/lib/project-context";
import { SectionTitle } from "../SectionTitle";
import { parseBudget } from "./helpers";
import { s } from "./styles";

/** Settings → Review: the workspace token budget for injected project-context documents. */
export function SettingsProjectContext() {
  const t = useTranslations("settings");
  const settings = useSettings();
  const update = useUpdateSettings();
  // null = untouched: show the saved value (or the default when unset).
  const [draft, setDraft] = React.useState<string | null>(null);
  const [invalid, setInvalid] = React.useState(false);

  const saved = settings.data?.project_context_budget ?? PROJECT_CONTEXT_BUDGET_DEFAULT;
  const value = draft ?? String(saved);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const budget = parseBudget(value);
    setInvalid(budget === null);
    if (budget === null) return;
    update.mutate({ project_context_budget: budget }, { onSuccess: () => setDraft(null) });
  };

  if (settings.isLoading) {
    return (
      <div style={s.wrap}>
        <SectionTitle title={t("review.title")} body={t("review.body")} />
        <Skeleton height={36} width={240} />
      </div>
    );
  }
  if (settings.isError || !settings.data) {
    return <ErrorState body={t("review.loadError")} onRetry={() => settings.refetch()} />;
  }

  return (
    <form style={s.wrap} onSubmit={submit} noValidate>
      <SectionTitle title={t("review.title")} body={t("review.body")} />
      <label htmlFor="project-context-budget" style={s.label}>
        {t("review.budgetLabel")}
      </label>
      <div style={s.row}>
        <input
          id="project-context-budget"
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            setDraft(e.target.value);
            setInvalid(false);
          }}
          aria-invalid={invalid}
          aria-describedby="project-context-budget-hint"
          style={s.input}
        />
        <Button kind="secondary" size="md" type="submit" disabled={update.isPending}>
          {t("review.save")}
        </Button>
      </div>
      <p id="project-context-budget-hint" style={s.hint}>
        {t("review.budgetHint", { default: PROJECT_CONTEXT_BUDGET_DEFAULT, max: PROJECT_CONTEXT_BUDGET_MAX })}
      </p>
      {invalid && (
        <p role="alert" style={s.error}>
          {t("review.budgetInvalid", { max: PROJECT_CONTEXT_BUDGET_MAX })}
        </p>
      )}
      {update.isSuccess && !invalid && draft === null && (
        <p role="status" style={s.saved}>
          {t("review.saved")}
        </p>
      )}
    </form>
  );
}
