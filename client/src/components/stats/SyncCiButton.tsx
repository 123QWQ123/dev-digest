"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { useCiRefresh } from "@/lib/hooks/ci";
import { s } from "./styles";

export function SyncCiButton() {
  const t = useTranslations("stats.sync");
  const refresh = useCiRefresh();
  // GitHub being down still answers 200: the repositories that failed are listed in `unreachable`.
  const failed = refresh.isError || (refresh.data?.unreachable.length ?? 0) > 0;
  const done = refresh.data && !failed ? t("done", { n: refresh.data.ingested }) : "";
  return (
    <div style={s.sync}>
      {/* Always mounted so the result is announced. */}
      <span role="status" style={s.note}>
        {done}
      </span>
      {failed && (
        <span role="alert" style={s.syncFailed}>
          {t("failed")}
        </span>
      )}
      <Button
        size="sm"
        icon="RefreshCw"
        disabled={refresh.isPending}
        loading={refresh.isPending}
        onClick={() => refresh.mutate()}
      >
        {t("button")}
      </Button>
    </div>
  );
}
