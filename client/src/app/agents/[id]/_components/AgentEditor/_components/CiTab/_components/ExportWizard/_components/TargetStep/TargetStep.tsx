/* Wizard step 1 — pick the CI target (GitHub Actions only) and the repository (AC-3, AC-4). */
import { useTranslations } from "next-intl";
import { Badge, ErrorState, FormField, SelectInput, Skeleton } from "@devdigest/ui";
import { useRepos } from "@/lib/hooks/core";
import { TARGETS } from "../../constants";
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
        {TARGETS.map((target) => (
          <div
            key={target.key}
            aria-disabled={target.enabled ? undefined : "true"}
            tabIndex={target.enabled ? undefined : 0}
            style={s.card(target.enabled)}
          >
            <strong>{t(`targets.${target.labelKey}`)}</strong>
            <Badge>{target.enabled ? t("recommended") : t("soon")}</Badge>
            <span style={s.desc}>{t(`targets.${target.descKey}`)}</span>
          </div>
        ))}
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
