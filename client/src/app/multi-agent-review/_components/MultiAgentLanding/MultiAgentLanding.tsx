/* /multi-agent-review — opens the latest multi-agent run, or the Configure run screen when there is none
   (or when `?new=1`). Never lists runs. */
"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { useAgents } from "@/lib/hooks/agents";
import { useLatestMultiRun } from "@/lib/hooks/multi-agent";
import { ConfigureRun } from "../ConfigureRun";
import { s } from "../styles";

export function MultiAgentLanding() {
  const t = useTranslations("multiAgent.page");
  const tc = useTranslations("multiAgent.checklist");
  const router = useRouter();
  const forceNew = useSearchParams().get("new") === "1";
  const agents = useAgents();
  const latest = useLatestMultiRun();
  const latestId = latest.data?.id;

  // An existing run opens in place; `?new=1` keeps the user on the Configure run screen.
  React.useEffect(() => {
    if (!forceNew && latestId) router.replace(`/multi-agent-review/${latestId}`);
  }, [forceNew, latestId, router]);

  const showConfigure = forceNew || latest.data === null;
  const body = (() => {
    if (agents.isError || (!forceNew && latest.isError)) {
      return (
        <ErrorState
          title={t("loadError")}
          onRetry={() => {
            void agents.refetch();
            void latest.refetch();
          }}
        />
      );
    }
    if (agents.isLoading || (!forceNew && latest.isLoading)) return <Skeleton height={96} />;
    if (!agents.data?.some((a) => a.enabled)) {
      return (
        <EmptyState
          icon="Cpu"
          title={tc("emptyTitle")}
          body={tc("emptyBody")}
          cta={tc("emptyCta")}
          onCta={() => router.push("/agents")}
        />
      );
    }
    return showConfigure ? <ConfigureRun /> : <Skeleton height={96} />;
  })();

  return (
    <AppShell crumb={[{ label: t("breadcrumb") }]}>
      <div style={s.page}>
        <h1 style={s.h1}>{t("title")}</h1>
        <p style={s.subtitle}>{t("subtitle")}</p>
        {body}
      </div>
    </AppShell>
  );
}
