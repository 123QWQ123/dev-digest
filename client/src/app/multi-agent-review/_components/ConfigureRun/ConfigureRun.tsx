/* Configure run — pick a repository and a pull request, then the agents to run (AgentChecklist). */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FormField, SelectInput, Skeleton } from "@devdigest/ui";
import { AgentChecklist } from "@/components/multi-agent/AgentChecklist";
import { usePulls, useRepos } from "@/lib/hooks/core";
import { s } from "./styles";

export function ConfigureRun() {
  const t = useTranslations("multiAgent.configure");
  const router = useRouter();
  const repos = useRepos();
  const [pickedRepoId, setPickedRepoId] = React.useState<string | null>(null);
  const [pickedPrId, setPickedPrId] = React.useState("");

  // The selection is derived: the first repository until the user picks one.
  const repoId = pickedRepoId ?? repos.data?.[0]?.id ?? null;
  const pulls = usePulls(repoId);
  const prId = pulls.data?.some((p) => p.id === pickedPrId) ? pickedPrId : "";

  if (repos.isLoading) return <Skeleton height={96} />;
  if (repos.isError) return <p style={s.error} role="alert">{t("reposError")}</p>;
  if (!repos.data?.length) return <p>{t("noRepos")}</p>;

  const prOptions = (pulls.data ?? [])
    .filter((p): p is typeof p & { id: string } => !!p.id)
    .map((p) => ({ value: p.id, label: t("prLabel", { number: p.number, title: p.title }) }));

  return (
    <section style={s.root} aria-label={t("title")}>
      <FormField label={t("repo")}>
        <SelectInput
          value={repoId ?? ""}
          onChange={(v) => {
            setPickedRepoId(v);
            setPickedPrId("");
          }}
          options={repos.data.map((r) => ({ value: r.id, label: r.full_name }))}
          mono={false}
        />
      </FormField>
      <FormField label={t("pr")}>
        <SelectInput
          value={prId}
          onChange={setPickedPrId}
          options={[{ value: "", label: t("prPlaceholder") }, ...prOptions]}
          mono={false}
        />
      </FormField>
      {pulls.isError && <p style={s.error} role="alert">{t("pullsError")}</p>}
      <AgentChecklist
        prId={prId || null}
        onStarted={(id) => router.push(`/multi-agent-review/${id}`)}
      />
    </section>
  );
}
