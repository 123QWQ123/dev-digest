/* Wizard step 4 — open a PR or download a zip (AC-22, AC-23, AC-24, AC-53). */
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { InstallMethod } from "../../constants";
import { safePrUrl } from "../../helpers";
import { s } from "./styles";

interface Props {
  method: InstallMethod;
  onMethod: (m: InstallMethod) => void;
  repoName: string;
  fileCount: number;
  prUrl: string | null;
  failed: boolean;
  onRetry: () => void;
}

export function InstallStep({ method, onMethod, repoName, fileCount, prUrl, failed, onRetry }: Props) {
  const t = useTranslations("ci.exportWizard");
  const href = safePrUrl(prUrl);
  const cards: { value: InstallMethod; title: string; body: string }[] = [
    { value: "pr", title: t("installCardTitle"), body: t("installCardBody", { repo: repoName, count: fileCount }) },
    { value: "zip", title: t("zipCardTitle"), body: t("zipCardBody") },
  ];

  return (
    <div>
      <div role="radiogroup" aria-label={t("steps.install")} style={s.cards}>
        {cards.map((c) => (
          <label key={c.value} style={s.card(method === c.value)}>
            <input
              type="radio"
              name="ci-install-method"
              checked={method === c.value}
              onChange={() => onMethod(c.value)}
            />
            <strong>{c.title}</strong>
            <span style={s.body}>{c.body}</span>
          </label>
        ))}
      </div>
      {href && method === "pr" && (
        <p role="status" style={s.result}>
          {t("prOpened")}{" "}
          <a href={href} target="_blank" rel="noopener noreferrer">
            {t("viewPr")}
          </a>
        </p>
      )}
      {failed && (
        <div role="alert" style={s.error}>
          <span>{method === "pr" ? t("installError") : t("zipError")}</span>
          <Button kind="secondary" size="sm" onClick={onRetry}>
            {t("retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
