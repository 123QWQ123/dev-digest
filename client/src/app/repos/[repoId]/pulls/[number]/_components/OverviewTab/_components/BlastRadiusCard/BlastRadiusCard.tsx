/* BlastRadiusCard — the impact map of a PR: changed symbols, their callers (file:line on
   GitHub) and the endpoints / cron jobs that depend on them. Reads the report precomputed by
   the server from the repo-intel index (no model). All names are rendered as React text. */
"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Button, SectionLabel, Skeleton } from "@devdigest/ui";
import { usePrBlast } from "@/lib/hooks/blast";
import type { BlastView } from "./constants";
import { unlistedSymbols } from "./helpers";
import { s } from "./styles";
import { BlastGraph } from "./_components/BlastGraph";
import { BlastTree } from "./_components/BlastTree";
import { DegradedBadge } from "./_components/DegradedBadge";
import { PriorPrs } from "./_components/PriorPrs";
import { StatRow } from "./_components/StatRow";
import { ViewSwitch } from "./_components/ViewSwitch";

interface BlastRadiusCardProps {
  prId: string | null;
  repoId: string;
  repoFullName: string | null;
  headSha: string;
  /** Rendered at the top of the card body in every loaded / failed state (PR Brief notes). */
  children?: React.ReactNode;
}

export function BlastRadiusCard({ prId, repoId, repoFullName, headSha, children }: BlastRadiusCardProps) {
  const t = useTranslations("blast");
  const { data: report, isLoading, isError, refetch } = usePrBlast(prId);
  const [view, setView] = useState<BlastView>("tree");

  if (isLoading) {
    return (
      <section aria-busy="true">
        <SectionLabel icon="Workflow">{t("title")}</SectionLabel>
        <Skeleton height={120} />
      </section>
    );
  }

  if (isError || !report) {
    return (
      <section>
        <SectionLabel icon="Workflow">{t("title")}</SectionLabel>
        <div style={s.card}>
          {children}
          <div style={s.error} role="alert">
            {t("loadFailed")}
          </div>
          <div>
            <Button kind="secondary" size="sm" onClick={() => refetch()}>
              {t("retry")}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const hasSymbols = report.stats.symbols > 0;
  const hasDownstream = report.downstream.length > 0;
  const unlisted = unlistedSymbols(report);

  return (
    <section>
      <SectionLabel
        icon="Workflow"
        right={
          <div style={s.headerRight}>
            {report.degraded && <DegradedBadge reason={report.reason} repoId={repoId} prId={prId} />}
            {hasDownstream && <ViewSwitch view={view} onChange={setView} />}
          </div>
        }
      >
        {t("title")}
      </SectionLabel>
      <div style={s.card}>
        {children}
        {hasSymbols && <StatRow stats={report.stats} />}
        {!hasSymbols && <div style={s.message}>{t("noSymbols")}</div>}
        {hasSymbols && !hasDownstream && (
          <div style={s.message}>{t("noDownstream", { count: report.stats.symbols })}</div>
        )}
        {hasDownstream && view === "tree" && (
          <BlastTree
            groups={report.downstream}
            limit={report.limits.max_callers_per_symbol}
            repoFullName={repoFullName}
            indexedSha={report.indexed_sha}
            headSha={headSha}
          />
        )}
        {hasDownstream && view === "graph" && (
          <BlastGraph
            groups={report.downstream}
            repoFullName={repoFullName}
            indexedSha={report.indexed_sha}
            headSha={headSha}
          />
        )}
        {unlisted > 0 && <div style={s.muted}>{t("moreSymbols", { count: unlisted })}</div>}
        <PriorPrs prId={prId} repoFullName={repoFullName} />
      </div>
    </section>
  );
}
