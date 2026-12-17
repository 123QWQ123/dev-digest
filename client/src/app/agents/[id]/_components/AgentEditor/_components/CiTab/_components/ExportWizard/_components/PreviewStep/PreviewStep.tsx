/* Wizard step 2 — generated files; the workflow is editable (AC-5, AC-7, AC-14, AC-25). */
import React from "react";
import { useTranslations } from "next-intl";
import { ErrorState, Skeleton, Textarea } from "@devdigest/ui";
import type { CiPreview } from "@devdigest/shared";
import { s } from "./styles";
import { RUNNER_PATH } from "./constants";

interface Props {
  data: CiPreview | undefined;
  isPending: boolean;
  isError: boolean;
  workflow: string;
  onWorkflow: (text: string) => void;
  onRetry: () => void;
}

export function PreviewStep({ data, isPending, isError, workflow, onWorkflow, onRetry }: Props) {
  const t = useTranslations("ci.exportWizard");
  const [selected, setSelected] = React.useState<string | null>(null);

  if (isPending) return <Skeleton height={200} />;
  if (isError || !data) return <ErrorState title={t("previewError")} onRetry={onRetry} />;

  const current = data.files.find((f) => f.path === selected) ?? data.files.find((f) => f.editable) ?? data.files[0];
  let content;
  if (current?.editable) {
    content = <Textarea mono rows={16} value={workflow} onChange={onWorkflow} />;
  } else if (current?.path === RUNNER_PATH) {
    content = <p>{t("runnerNotShown")}</p>;
  } else if (current && current.contents === "") {
    content = <p>{t("emptyFile")}</p>;
  } else {
    content = <pre className="mono" style={s.pre}>{current?.contents}</pre>;
  }

  return (
    <div>
      <div style={s.layout}>
        <div>
          <div style={s.label}>{t("filesToCreate")}</div>
          {data.files.map((f) => (
            <button
              key={f.path}
              type="button"
              className="mono"
              aria-pressed={f.path === current?.path}
              style={s.file(f.path === current?.path)}
              onClick={() => setSelected(f.path)}
            >
              {f.path}
              {f.editable && ` (${t("editable")})`}
            </button>
          ))}
        </div>
        <div>{content}</div>
      </div>
      {/* Announced when it appears after the preview loads. */}
      <div role="alert" style={s.blocked}>
        {!data.provider_ok && <p>{t("providerBlocked")}</p>}
        {!data.runner_ok && <p>{t("runnerMissing")}</p>}
      </div>
    </div>
  );
}
