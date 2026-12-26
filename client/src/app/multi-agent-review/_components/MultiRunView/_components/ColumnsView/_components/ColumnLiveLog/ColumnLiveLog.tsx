/* Live log of one running column (SSE of that single run), with a polite status line for screen readers. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { LiveLogStream } from "@devdigest/ui";
import { eventsToLog } from "@/components/run-trace/RunTraceDrawer/helpers";
import { useRunEvents } from "@/lib/hooks/reviews";

const LOG_HEIGHT = 140;

export function ColumnLiveLog({ runId, agentName }: { runId: string; agentName: string }) {
  const t = useTranslations("multiAgent.columns");
  const { events, running } = useRunEvents([runId]);
  return (
    <div>
      <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {t("running", { agent: agentName })}
      </span>
      <LiveLogStream log={eventsToLog(events)} running={running} height={LOG_HEIGHT} />
    </div>
  );
}
