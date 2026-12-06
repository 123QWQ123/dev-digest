/* PriorPrs — merged PRs that touched the same files. Collapsed by default and fetched only
   when opened (one cached GitHub request on the server). Its failure never breaks the card. */
"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Icon, Skeleton } from "@devdigest/ui";
import { usePrHistory } from "@/lib/hooks/blast";
import { githubPrUrl } from "@/lib/github-urls";
import { s } from "./styles";

export function PriorPrs({ prId, repoFullName }: { prId: string | null; repoFullName: string | null }) {
  const t = useTranslations("blast");
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} style={s.toggle}>
        <Icon.ChevronDown size={14} style={s.chevron(open)} />
        {t("prior.title")}
      </button>
      {open && <PriorPrsBody prId={prId} repoFullName={repoFullName} />}
    </div>
  );
}

function PriorPrsBody({ prId, repoFullName }: { prId: string | null; repoFullName: string | null }) {
  const t = useTranslations("blast");
  const { data, isLoading, isError } = usePrHistory(prId);

  if (isLoading) {
    return (
      <div style={s.body}>
        <Skeleton height={48} />
      </div>
    );
  }
  if (isError || !data || (data.status === "unavailable" && data.reason === "github_error")) {
    return (
      <div style={s.error} role="alert">
        {t("prior.error")}
      </div>
    );
  }
  if (data.status === "unavailable" && data.reason === "no_token") {
    return (
      <div style={s.message}>
        {t("prior.noToken")} <Link href="/settings/api-keys">{t("prior.settingsLink")}</Link>
      </div>
    );
  }
  if (data.history.length === 0) return <div style={s.message}>{t("prior.empty")}</div>;

  return (
    <div style={s.body}>
      <ul style={s.list}>
        {data.history.map((h) => (
          <li key={h.pr_number} style={s.item}>
            <span>
              {repoFullName ? (
                <a href={githubPrUrl(repoFullName, h.pr_number)} target="_blank" rel="noopener noreferrer">
                  #{h.pr_number} {h.title}
                </a>
              ) : (
                `#${h.pr_number} ${h.title}`
              )}
            </span>
            <span style={s.meta}>
              {h.author} · {h.merged_at.slice(0, 10)} · {t("prior.filesOverlap", { count: h.files_overlap.length })}
            </span>
          </li>
        ))}
      </ul>
      {data.files_considered < data.files_total && (
        <div style={s.meta}>{t("prior.considered", { considered: data.files_considered, total: data.files_total })}</div>
      )}
    </div>
  );
}
