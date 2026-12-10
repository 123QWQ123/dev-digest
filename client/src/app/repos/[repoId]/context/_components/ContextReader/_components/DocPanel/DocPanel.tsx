"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { DocTypeBadge } from "@/components/project-context";
import type { ContextResyncPhase } from "@/lib/hooks/context";
import type { SpecFile } from "@/lib/types";
import { PANEL_PATH_MAX } from "../../constants";
import { truncateStart } from "../../helpers";
import { ResyncControl } from "../ResyncControl";
import { s } from "./styles";

/** Left panel: filter, Resync, and the flat list of documents with the active one marked. */
export function DocPanel({
  docs,
  selectedPath,
  filter,
  onFilterChange,
  onSelect,
  resync,
}: {
  docs: SpecFile[];
  selectedPath: string | null;
  filter: string;
  onFilterChange: (value: string) => void;
  onSelect: (path: string) => void;
  resync: { phase: ContextResyncPhase; retryAfterS: number | null; onResync: () => void };
}) {
  const t = useTranslations("context");
  return (
    <section aria-label={t("reader.panelLabel")} style={s.panel}>
      <div style={s.header}>
        <ResyncControl {...resync} />
        <input
          value={filter}
          onChange={(e) => onFilterChange(e.target.value)}
          placeholder={t("filterPlaceholder")}
          aria-label={t("filterPlaceholder")}
          style={s.filter}
        />
      </div>
      {docs.length === 0 ? (
        <p style={s.hint}>{t("noMatch")}</p>
      ) : (
        <ul style={s.list}>
          {docs.map((d) => {
            const active = d.path === selectedPath;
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
                  <span className="mono" style={s.path}>
                    {truncateStart(d.path, PANEL_PATH_MAX)}
                  </span>
                  <DocTypeBadge type={d.type} />
                  <span style={s.tokens}>{t("tokens", { count: d.tokens })}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
