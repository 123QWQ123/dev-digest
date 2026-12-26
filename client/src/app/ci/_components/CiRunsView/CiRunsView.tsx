/* /ci — CI Runs: reviews executed inside CI, pulled from GitHub on open and on Refresh (SPEC-09 AC-28, 33, 36-41, 59, 60). */
"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { CiRunsTable } from "@/components/ci/CiRunsTable";
import { useCiRefreshOnOpen, useCiRuns } from "@/lib/hooks/ci";
import { s } from "./styles";

/** Newest first, at most this many (AC-38). */
const RUNS_LIMIT = 100;

export function CiRunsView() {
  const t = useTranslations("ci.runs");
  const tp = useTranslations("ci.page");
  const router = useRouter();
  const refresh = useCiRefreshOnOpen();
  const runs = useCiRuns({ limit: RUNS_LIMIT });
  const skipped = refresh.data?.skipped ?? 0;
  const unreachable = refresh.data?.unreachable ?? [];

  let body;
  if (runs.isLoading) {
    body = <Skeleton height={200} />;
  } else if (runs.isError || !runs.data) {
    body = <ErrorState title={t("loadError")} onRetry={() => void runs.refetch()} />;
  } else if (runs.data.length === 0) {
    body = (
      <EmptyState
        icon="Workflow"
        title={t("emptyTitle")}
        body={t("emptyBody")}
        cta={t("emptyCta")}
        onCta={() => router.push("/agents")}
      />
    );
  } else {
    body = <CiRunsTable runs={runs.data} showAgent />;
  }

  return (
    <AppShell crumb={[{ label: tp("crumb") }]}>
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h1 style={s.h1}>{t("title")}</h1>
            <p style={s.subtitle}>{t("subtitle")}</p>
          </div>
          <div style={s.right}>
            <Button
              kind="secondary"
              icon="RefreshCw"
              disabled={refresh.isPending}
              loading={refresh.isPending}
              onClick={() => refresh.mutate()}
            >
              {refresh.isPending ? t("refreshing") : t("refresh")}
            </Button>
          </div>
        </div>
        {/* Always mounted so a notice that appears after a refresh is announced. */}
        <div role="status" style={s.notices}>
          {skipped > 0 && <span>{t("skipped", { count: skipped })}</span>}
          {unreachable.map((repo) => (
            <span key={repo} style={s.warning}>
              {t("unreachable", { repo })}
            </span>
          ))}
        </div>
        {body}
      </div>
    </AppShell>
  );
}
