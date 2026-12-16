/* Agent CI tab — where the agent is installed, the CI gate and its CI run history (SPEC-09 AC-1, 2, 28, 42-45, 51). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, FormField, SelectInput, Skeleton } from "@devdigest/ui";
import type { Agent, CiFailOn } from "@devdigest/shared";
import { CiRunsTable } from "@/components/ci/CiRunsTable";
import { useUpdateAgent } from "@/lib/hooks/agents";
import { useCiInstallations, useCiRefreshOnOpen, useCiRuns } from "@/lib/hooks/ci";
import { CI_FAIL_ON_VALUES, HISTORY_LIMIT } from "./constants";
import { ExportWizard } from "./_components/ExportWizard";
import { s } from "./styles";

export function CiTab({ agent }: { agent: Agent }) {
  const t = useTranslations("ci");
  const ta = useTranslations("agents");
  useCiRefreshOnOpen();
  const installations = useCiInstallations(agent.id);
  const runs = useCiRuns({ agentId: agent.id, limit: HISTORY_LIMIT });
  const update = useUpdateAgent();
  const [wizard, setWizard] = React.useState<{ repoId: string | null } | null>(null);
  // The control that opened the wizard; Esc / Close returns focus to it.
  const openerRef = React.useRef<HTMLElement | null>(null);

  const openWizard = (repoId: string | null) => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setWizard({ repoId });
  };
  const closeWizard = () => {
    setWizard(null);
    openerRef.current?.focus();
  };
  const failOnOptions = CI_FAIL_ON_VALUES.map((v) => ({ value: v, label: ta(`config.ciFailOnOptions.${v}`) }));

  let installed;
  if (installations.isLoading) {
    installed = <Skeleton height={60} />;
  } else if (installations.isError || !installations.data) {
    installed = <ErrorState title={t("ciTab.loadError")} onRetry={() => void installations.refetch()} />;
  } else if (installations.data.length === 0) {
    installed = (
      <EmptyState
        icon="Workflow"
        title={t("ciTab.notExportedTitle")}
        body={t("ciTab.notExportedBody")}
        cta={t("ciTab.addToCi")}
        onCta={() => openWizard(null)}
      />
    );
  } else {
    installed = installations.data.map((i) => (
      <div key={i.id} style={s.row}>
        <span style={s.repo}>{i.repo}</span>
        <span>{t("ciTab.targetGha")}</span>
        {i.workflow_version != null && <span>{t("ciTab.workflowVersion", { n: i.workflow_version })}</span>}
        <span style={s.muted}>{t("ciTab.installedAt", { date: new Date(i.installed_at).toLocaleDateString() })}</span>
        <span>{i.latest_verdict ? t(`runs.verdict.${i.latest_verdict}`) : t("runs.costUnknown")}</span>
        <Button kind="secondary" size="sm" onClick={() => openWizard(i.repo_id)}>
          {t("ciTab.updateCiConfig")}
        </Button>
      </div>
    ));
  }

  let history;
  if (runs.isLoading) {
    history = <Skeleton height={120} />;
  } else if (runs.isError || !runs.data) {
    history = <ErrorState title={t("runs.loadError")} onRetry={() => void runs.refetch()} />;
  } else if (runs.data.length === 0) {
    history = <p style={s.muted}>{t("runs.emptyTitle")}</p>;
  } else {
    history = <CiRunsTable runs={runs.data} showAgent={false} />;
  }

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <div>
          <h2 style={s.h2}>{t("ciTab.heading")}</h2>
          <p style={s.subtitle}>{t("ciTab.subtitle")}</p>
        </div>
        <div style={s.right}>
          <Button kind="primary" icon="Plus" onClick={() => openWizard(null)}>
            {t("ciTab.addToCi")}
          </Button>
        </div>
      </div>
      <section>
        <h3 style={s.h3}>{t("ciTab.installationsTitle")}</h3>
        {installed}
      </section>
      <FormField label={ta("config.ciFailOn")} hint={t("ciTab.failOnNote")}>
        <SelectInput
          value={agent.ci_fail_on}
          onChange={(v) => update.mutate({ id: agent.id, patch: { ci_fail_on: v as CiFailOn } })}
          options={failOnOptions}
        />
        {update.isError && (
          <div role="alert" style={s.error}>
            {t("ciTab.saveError")}
          </div>
        )}
      </FormField>
      <section>
        <h3 style={s.h3}>{t("ciTab.historyTitle")}</h3>
        {history}
      </section>
      {wizard && <ExportWizard agent={agent} initialRepoId={wizard.repoId} onClose={closeWizard} />}
    </div>
  );
}
