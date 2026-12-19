/* Export wizard state machine (SPEC-09): step, options, generated workflow and the preview / install calls. */
import React from "react";
import type { Agent, CiFailOn, CiPostAs } from "@devdigest/shared";
import { useUpdateAgent } from "@/lib/hooks/agents";
import { downloadBase64Zip, useCiInstall, useCiPreview, useCiZip } from "@/lib/hooks/ci";
import { STEP_INSTALL, STEP_PREVIEW, STEP_TARGET, type InstallMethod } from "./constants";
import { workflowOf } from "./helpers";

export function useExportWizard(agent: Agent, initialRepoId: string | null) {
  const [step, setStep] = React.useState(STEP_TARGET);
  const [repoId, setRepoId] = React.useState(initialRepoId ?? "");
  const [postAs, setPostAs] = React.useState<CiPostAs>("github_review");
  const [includeReopened, setIncludeReopened] = React.useState(false);
  const [failOn, setFailOn] = React.useState<CiFailOn>(agent.ci_fail_on);
  const [workflow, setWorkflow] = React.useState("");
  const [workflowEdited, setWorkflowEdited] = React.useState(false);
  const [method, setMethod] = React.useState<InstallMethod>("pr");
  const [configuring, setConfiguring] = React.useState(false);
  const [configureFailed, setConfigureFailed] = React.useState(false);
  const preview = useCiPreview(agent.id);
  const install = useCiInstall(agent.id);
  const zip = useCiZip(agent.id);
  const updateAgent = useUpdateAgent();

  const options = { repo_id: repoId, post_as: postAs, include_reopened: includeReopened };

  /** Generates the files; an edited workflow is never overwritten (AC-55). Errors surface via `preview.isError`. */
  const loadPreview = async (): Promise<boolean> => {
    try {
      const res = await preview.mutateAsync(options);
      if (!workflowEdited) setWorkflow(workflowOf(res));
      return true;
    } catch {
      return false;
    }
  };

  const toPreview = () => {
    setStep(STEP_PREVIEW);
    void loadPreview();
  };

  /** Configure → Install: save the gate first (AC-50), then regenerate with the chosen options. */
  const toInstall = async () => {
    setConfiguring(true);
    setConfigureFailed(false);
    try {
      if (failOn !== agent.ci_fail_on) await updateAgent.mutateAsync({ id: agent.id, patch: { ci_fail_on: failOn } });
      if (await loadPreview()) setStep(STEP_INSTALL);
    } catch {
      setConfigureFailed(true);
    } finally {
      setConfiguring(false);
    }
  };

  const submit = async () => {
    const body = { ...options, workflow };
    try {
      if (method === "zip") {
        const res = await zip.mutateAsync(body);
        downloadBase64Zip(res.filename, res.base64);
      } else {
        await install.mutateAsync(body);
      }
    } catch {
      // The error is shown from the mutation state (`install.isError` / `zip.isError`).
    }
  };

  const editWorkflow = (text: string) => {
    setWorkflow(text);
    setWorkflowEdited(true);
  };

  const previewReady = !!preview.data && preview.data.provider_ok && preview.data.runner_ok && !preview.isPending;

  return {
    step, setStep, repoId, setRepoId, postAs, setPostAs, includeReopened, setIncludeReopened,
    failOn, setFailOn, workflow, editWorkflow, method, setMethod,
    preview, install, zip, previewReady, configuring, configureFailed,
    toPreview, toInstall, submit, loadPreview,
  };
}
