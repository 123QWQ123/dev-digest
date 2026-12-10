"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { s } from "./styles";

const SHA_LENGTH = 7;

/** "N files · ≈ T tokens total" + "Refreshed <relative> · <sha7>" (absolute time on hover and focus). */
export function ReaderFooter({
  files,
  tokens,
  lastSync,
}: {
  files: number;
  tokens: number;
  lastSync: { at: string | null; sha: string | null };
}) {
  const t = useTranslations("context");
  const format = useFormatter();
  const [tipOpen, setTipOpen] = React.useState(false);
  const tipId = React.useId();
  const at = lastSync.at ? new Date(lastSync.at) : null;
  const known = at !== null && !Number.isNaN(at.getTime());

  return (
    <p style={s.footer}>
      <span>{t("footer", { files, tokens })}</span>
      {known ? (
        <span
          tabIndex={0}
          style={s.refreshed}
          aria-describedby={tipOpen ? tipId : undefined}
          onMouseEnter={() => setTipOpen(true)}
          onMouseLeave={() => setTipOpen(false)}
          onFocus={() => setTipOpen(true)}
          onBlur={() => setTipOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setTipOpen(false)}
        >
          {t("reader.refreshed", {
            when: format.relativeTime(at),
            sha: (lastSync.sha ?? "").slice(0, SHA_LENGTH),
          })}
          {tipOpen && (
            <span id={tipId} role="tooltip" style={s.tip}>
              {format.dateTime(at, { dateStyle: "medium", timeStyle: "short" })}
            </span>
          )}
        </span>
      ) : (
        <span>{t("reader.refreshedUnknown")}</span>
      )}
    </p>
  );
}
