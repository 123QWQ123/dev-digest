/* Wizard step 1 — the CI target (GitHub Actions, the only one with a generator) and the repository (AC-3, AC-4). */
import { useTranslations } from "next-intl";
import { Badge, ErrorState, FormField, SelectInput, Skeleton } from "@devdigest/ui";
import { useRepos } from "@/lib/hooks/core";
import { TARGET } from "../../constants";
import { s } from "./styles";

export function TargetStep({ repoId, onRepo }: { repoId: string; onRepo: (id: string) => void }) {
  const t = useTranslations("ci.exportWizard");
  const repos = useRepos();
  const options = [
    { value: "", label: t("repoPlaceholderPick") },
    ...(repos.data ?? []).map((r) => ({ value: r.id, label: r.full_name })),
  ];

  return (
    <div>
      <div style={s.cards}>
        <button type="button" aria-pressed="true" style={s.card}>
          <strong>{t(`targets.${TARGET.labelKey}`)}</strong>
          <Badge>{t("recommended")}</Badge>
          <span style={s.desc}>{t(`targets.${TARGET.descKey}`)}</span>
        </button>
      </div>
      {repos.isLoading && <Skeleton height={40} />}
      {repos.isError && <ErrorState title={t("reposError")} onRetry={() => void repos.refetch()} />}
      {repos.data && (
        <FormField label={t("repoLabel")} hint={t("repoHint")} required>
          <SelectInput value={repoId} onChange={onRepo} options={options} mono={false} />
        </FormField>
      )}
    </div>
  );
}
