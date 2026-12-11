"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import { DocTypeBadge } from "@/components/project-context";
import type { ContextResyncPhase } from "@/lib/hooks/context";
import type { SpecFile } from "@/lib/types";
import { splitDocPath } from "../../helpers";
import { ResyncControl } from "../ResyncControl";
import { s } from "./styles";

/**
 * Left panel (full height): page heading + repo, filter and Resync, the flat list of documents
 * (file name over its folder, type badge) with the active one boxed, and the totals footer.
 */
export function DocPanel({
  heading,
  repoName,
  docs,
  selectedPath,
  filter,
  onFilterChange,
  onSelect,
  resync,
  footer,
}: {
  heading: React.ReactNode;
  repoName: string | null;
  docs: SpecFile[];
  selectedPath: string | null;
  filter: string;
  onFilterChange: (value: string) => void;
  onSelect: (path: string) => void;
  resync: { phase: ContextResyncPhase; retryAfterS: number | null; onResync: () => void };
  footer?: React.ReactNode;
}) {
  const t = useTranslations("context");
  return (
    <section aria-label={t("reader.panelLabel")} style={s.panel}>
      <div style={s.header}>
        {heading}
        {repoName && (
          <span className="mono" style={s.repo}>
            {repoName}
          </span>
        )}
      </div>
      <div style={s.tools}>
        <input
          value={filter}
          onChange={(e) => onFilterChange(e.target.value)}
          placeholder={t("filterPlaceholder")}
          aria-label={t("filterPlaceholder")}
          style={s.filter}
        />
        <ResyncControl {...resync} />
      </div>
      {docs.length === 0 ? (
        <p style={s.hint}>{t("noMatch")}</p>
      ) : (
        <ul style={s.list}>
          {docs.map((d) => {
            const active = d.path === selectedPath;
            const { name, dir } = splitDocPath(d.path);
            return (
              <li key={d.path}>
                <button
                  type="button"
                  aria-current={active ? "true" : undefined}
                  aria-label={d.path}
                  title={d.path}
                  style={s.item(active)}
                  onClick={() => onSelect(d.path)}
                >
                  <Icon.FileText size={14} style={s.icon(active)} />
                  <span style={s.text}>
                    <span className="mono" style={s.name}>
                      {name}
                    </span>
                    <span style={s.meta}>
                      <span className="mono" style={s.dir}>
                        {dir || "/"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span style={s.tokens}>{t("tokens", { count: d.tokens })}</span>
                    </span>
                  </span>
                  <span style={s.badge}>
                    <DocTypeBadge type={d.type} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {footer && <div style={s.footer}>{footer}</div>}
    </section>
  );
}
