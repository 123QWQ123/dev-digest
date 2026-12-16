/* Export to CI wizard (SPEC-09): Target → Preview → Configure → Install, in a modal. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, ExportWizardSteps, Modal } from "@devdigest/ui";
import type { Agent } from "@devdigest/shared";
import { STEP_CONFIGURE, STEP_KEYS, STEP_PREVIEW, STEP_TARGET } from "./constants";
import { useExportWizard } from "./useExportWizard";
import { TargetStep } from "./_components/TargetStep";
import { PreviewStep } from "./_components/PreviewStep";
import { ConfigureStep } from "./_components/ConfigureStep";
import { InstallStep } from "./_components/InstallStep";
import { useRepos } from "@/lib/hooks/core";
import { s } from "./styles";

interface Props {
  agent: Agent;
  initialRepoId: string | null;
  onClose: () => void;
}

export function ExportWizard({ agent, initialRepoId, onClose }: Props) {
  const t = useTranslations("ci.exportWizard");
  const w = useExportWizard(agent, initialRepoId);
  const repos = useRepos();
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const labels = STEP_KEYS.map((k) => t(`steps.${k}`));
  const repoName = repos.data?.find((r) => r.id === w.repoId)?.full_name ?? "";
  const fileCount = w.preview.data?.files.length ?? 0;
  const installPending = w.install.isPending || w.zip.isPending;
  const prDone = w.method === "pr" && !!w.install.data;
  const installFailed = w.method === "pr" ? w.install.isError : w.zip.isError;

  // `onClose` is a new function on every parent render; read it through a ref so the
  // effects below run once and a parent re-render never pulls focus out of a field.
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Focus moves into the dialog on open only (the opener regains focus in `onClose`).
  React.useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  // Esc closes the dialog.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  let body;
  let footer;
  if (w.step === STEP_TARGET) {
    body = <TargetStep repoId={w.repoId} onRepo={w.setRepoId} />;
    footer = (
      <Button kind="primary" disabled={!w.repoId} onClick={w.toPreview}>
        {t("continue")}
      </Button>
    );
  } else if (w.step === STEP_PREVIEW) {
    body = (
      <PreviewStep
        data={w.preview.data}
        isPending={w.preview.isPending}
        isError={w.preview.isError}
        workflow={w.workflow}
        onWorkflow={w.editWorkflow}
        onRetry={() => void w.loadPreview()}
      />
    );
    footer = (
      <>
        <Button kind="secondary" onClick={() => w.setStep(STEP_TARGET)}>
          {t("back")}
        </Button>
        <Button kind="primary" disabled={!w.previewReady} onClick={() => w.setStep(STEP_CONFIGURE)}>
          {t("continue")}
        </Button>
      </>
    );
  } else if (w.step === STEP_CONFIGURE) {
    body = (
      <ConfigureStep
        includeReopened={w.includeReopened}
        onIncludeReopened={w.setIncludeReopened}
        postAs={w.postAs}
        onPostAs={w.setPostAs}
        failOn={w.failOn}
        onFailOn={w.setFailOn}
        failed={w.configureFailed}
      />
    );
    footer = (
      <>
        <Button kind="secondary" disabled={w.configuring} onClick={() => w.setStep(STEP_PREVIEW)}>
          {t("back")}
        </Button>
        <Button kind="primary" disabled={w.configuring} loading={w.configuring} onClick={() => void w.toInstall()}>
          {t("continue")}
        </Button>
      </>
    );
  } else {
    body = (
      <InstallStep
        method={w.method}
        onMethod={w.setMethod}
        repoName={repoName}
        fileCount={fileCount}
        prUrl={w.install.data?.pr_url ?? null}
        failed={installFailed}
        onRetry={() => void w.submit()}
      />
    );
    footer = (
      <>
        <Button kind="secondary" disabled={installPending} onClick={() => w.setStep(STEP_CONFIGURE)}>
          {t("back")}
        </Button>
        {prDone ? (
          <Button kind="primary" onClick={onClose}>
            {t("close")}
          </Button>
        ) : (
          <Button kind="primary" disabled={installPending} loading={installPending} onClick={() => void w.submit()}>
            {installPending ? t("installing") : t("install")}
          </Button>
        )}
      </>
    );
  }

  return (
    <Modal
      title={t("title")}
      subtitle={t("subtitle", { agentName: agent.name })}
      onClose={onClose}
      footer={<div style={s.footer}>{footer}</div>}
    >
      <div ref={dialogRef} tabIndex={-1} style={s.dialog}>
        <div style={s.stepsBar} aria-current="step">
          <span role="status" style={s.srOnly}>
            {t("stepCurrent", { n: w.step + 1, total: STEP_KEYS.length, label: labels[w.step] })}
          </span>
          <ExportWizardSteps step={w.step} labels={labels} />
        </div>
        <div style={s.body}>{body}</div>
      </div>
    </Modal>
  );
}
