"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Skeleton } from "@devdigest/ui";
import type { AgentRunHistoryItem } from "@devdigest/shared";
import { StatPanel } from "@/components/stats";
import type { useAgentRunHistory } from "@/lib/hooks/agents";
import { HistoryRow } from "./_components/HistoryRow";
import { TraceViewer } from "./_components/TraceViewer";
import { COLUMNS } from "./constants";
import { s } from "./styles";

/** Counted runs of the period, newest first. Loaded rows stay when a later request fails. */
export function RunHistory({ history }: { history: ReturnType<typeof useAgentRunHistory> }) {
  const t = useTranslations("agents.stats.history");
  const [traced, setTraced] = React.useState<AgentRunHistoryItem | null>(null);
  const runs = history.data?.pages.flatMap((p) => p.items);
  const retry = () => void (history.isFetchNextPageError ? history.fetchNextPage() : history.refetch());

  return (
    <StatPanel title={t("title")} icon="History">
      {!runs && !history.isError && <Skeleton height={120} />}
      {runs && runs.length === 0 && <div style={s.note}>{t("empty")}</div>}
      {runs && runs.length > 0 && (
        <div style={s.scroll}>
          <table style={s.table} aria-label={t("title")}>
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c} scope="col" style={s.th}>
                    {t(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <HistoryRow key={run.run_id} run={run} onViewTrace={() => setTraced(run)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {history.isError && (
        <div role="alert" style={s.error}>
          {t("loadError")}
          <Button size="sm" onClick={retry}>
            {t("retry")}
          </Button>
        </div>
      )}
      {history.hasNextPage && !history.isError && (
        <div style={s.more}>
          <Button
            size="sm"
            disabled={history.isFetchingNextPage}
            loading={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            {t("showMore")}
          </Button>
        </div>
      )}
      <TraceViewer run={traced} onClose={() => setTraced(null)} />
    </StatPanel>
  );
}
