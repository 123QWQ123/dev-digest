/* BriefError — inline alert for a failed brief request, with Retry. A missing API key links to Settings. */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { s } from "./styles";

export function BriefError({ keyMissing = false, onRetry }: { keyMissing?: boolean; onRetry: () => void }) {
  const t = useTranslations("brief");
  return (
    <div role="alert" style={s.wrap}>
      <span style={s.text}>
        {keyMissing ? t("keyMissing") : t("error")}
        {keyMissing && (
          <>
            {" "}
            <Link href="/settings/api-keys">{t("keyMissingLink")}</Link>
          </>
        )}
      </span>
      <Button kind="secondary" size="sm" onClick={onRetry}>
        {t("retry")}
      </Button>
    </div>
  );
}
