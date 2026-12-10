/* ProjectContextSection — the "Project context — attached specs" part of Prompt
   assembly: every attached document with its source, tokens and status; included
   ones expand to the exact text injected into this run (from prompt_assembly.specs). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { ProjectContextEntry, ProjectContextStatus } from "@devdigest/shared";
import { formatTokenCount } from "@/components/run-cost";
import { projectContextLabel, splitProjectContextBlock } from "../../helpers";
import { s } from "./styles";

const STATUS_COLOR: Record<ProjectContextStatus, string> = {
  included: "var(--ok)",
  over_budget: "var(--warn)",
  missing: "var(--text-muted)",
};

function DocRow({ entry, text }: { entry: ProjectContextEntry; text: string | null }) {
  const t = useTranslations("runs");
  const [open, setOpen] = React.useState(false);
  return (
    <div style={s.row}>
      <div style={s.rowHead}>
        <span className="mono" style={s.path}>
          {entry.path}
        </span>
        <span style={s.meta}>{t("trace.projectContext.source", { kind: entry.source.kind, name: entry.source.name })}</span>
        <span className="mono" style={s.meta}>
          {t("trace.prompt.tokens", { count: formatTokenCount(entry.tokens) })}
        </span>
        <Badge color={STATUS_COLOR[entry.status]}>{t(`trace.projectContext.status.${entry.status}`)}</Badge>
        {text != null && (
          <button
            type="button"
            style={s.toggle}
            aria-expanded={open}
            aria-label={t(open ? "trace.projectContext.hideText" : "trace.projectContext.showText", { path: entry.path })}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? t("trace.collapse") : t("trace.expand")}
          </button>
        )}
      </div>
      {open && text != null && (
        <pre className="mono" style={s.pre}>
          {text || "—"}
        </pre>
      )}
    </div>
  );
}

export function ProjectContextSection({ entries, specs }: { entries: ProjectContextEntry[]; specs: string | null | undefined }) {
  const t = useTranslations("runs");
  const included = entries.filter((e) => e.status === "included");
  const texts = specs ? splitProjectContextBlock(specs, included.length) : null;
  // Each included entry owns the stored document text with its label (the prompt groups by type).
  const textFor = new Map<ProjectContextEntry, string>();
  included.forEach((e) => {
    const text = texts?.get(projectContextLabel(e.path));
    if (text != null) textFor.set(e, text);
  });
  return (
    <section style={s.wrap} aria-label={t("trace.projectContext.title")}>
      <h3 style={s.title}>{t("trace.projectContext.title")}</h3>
      {entries.map((entry, i) => (
        <DocRow
          key={`${i}:${entry.path}`}
          entry={entry}
          text={textFor.get(entry) ?? null}
        />
      ))}
      {specs && texts === null && (
        // The block did not split per document: show it as injected so the text is never lost.
        <div role="group" aria-label={t("trace.projectContext.rawBlock")}>
          <pre className="mono" style={s.pre} tabIndex={0}>
            {specs}
          </pre>
        </div>
      )}
    </section>
  );
}
