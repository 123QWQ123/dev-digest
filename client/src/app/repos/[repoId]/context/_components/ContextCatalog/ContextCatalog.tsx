"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { useContextFiles } from "@/lib/hooks/context";
import { DocPreviewModal, DocTypeBadge } from "@/components/project-context";
import { s } from "./styles";

/** The Project Context page body: filterable read-only list of the repo's documents. */
export function ContextCatalog({ repoId }: { repoId: string }) {
  const t = useTranslations("context");
  const files = useContextFiles(repoId);
  const [filter, setFilter] = React.useState("");
  const [preview, setPreview] = React.useState<{ path: string; tokens: number } | null>(null);

  const needle = filter.trim().toLowerCase();
  const all = files.data ?? [];
  const totalTokens = all.reduce((n, f) => n + f.tokens, 0);
  const rows = all.filter((f) => !needle || f.path.toLowerCase().includes(needle));

  let body: React.ReactNode;
  if (files.isLoading) {
    body = (
      <>
        <Skeleton height={36} />
        <Skeleton height={36} />
        <Skeleton height={36} />
      </>
    );
  } else if (files.isError) {
    body = <ErrorState body={t("loadError")} onRetry={() => void files.refetch()} />;
  } else if ((files.data ?? []).length === 0) {
    body = <EmptyState icon="Folder" title={t("empty.title")} body={t("empty.body")} />;
  } else if (rows.length === 0) {
    body = <p style={s.hint}>{t("noMatch")}</p>;
  } else {
    body = (
      <div style={s.list} role="list">
        {rows.map((f) => (
          <div key={f.path} role="listitem" style={s.row}>
            <span className="mono" style={s.path}>
              {f.path}
            </span>
            <DocTypeBadge type={f.type} />
            <span style={s.tokens}>{t("tokens", { count: f.tokens })}</span>
            <span style={s.attached} aria-label={t("attachedTo")}>
              {(f.attached_to ?? []).length === 0 ? (
                <span style={s.none}>{t("notAttached")}</span>
              ) : (
                (f.attached_to ?? []).map((o) => (
                  <Badge key={`${o.kind}:${o.id}`} icon={o.kind === "agent" ? "Cpu" : "Sparkles"}>
                    {o.name}
                  </Badge>
                ))
              )}
            </span>
            <button
              type="button"
              style={s.textBtn}
              aria-label={t("preview.buttonFor", { path: f.path })}
              onClick={() => setPreview({ path: f.path, tokens: f.tokens })}
            >
              {t("preview.button")}
            </button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <div>
          <h1 style={s.title}>{t("page.heading")}</h1>
          <p style={s.subtitle}>{t("page.subtitle")}</p>
        </div>
        {(files.data ?? []).length > 0 && (
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("filterPlaceholder")}
            aria-label={t("filterPlaceholder")}
            style={s.filter}
          />
        )}
      </div>
      {body}
      {all.length > 0 && !files.isError && (
        <p style={s.footer}>{t("footer", { files: all.length, tokens: totalTokens })}</p>
      )}
      {preview && (
        <DocPreviewModal repoId={repoId} path={preview.path} tokens={preview.tokens} onClose={() => setPreview(null)} />
      )}
    </div>
  );
}
