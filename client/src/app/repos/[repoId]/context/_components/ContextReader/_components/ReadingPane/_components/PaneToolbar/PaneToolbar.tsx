"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import { DocTypeBadge } from "@/components/project-context";
import type { SpecFile } from "@/lib/types";
import { s } from "./styles";

/** Path (wrapped), type, the document's token count and the agents / skills it is attached to. */
export function PaneToolbar({ doc }: { doc: SpecFile }) {
  const t = useTranslations("context");
  const attached = doc.attached_to ?? [];
  return (
    <div style={s.bar}>
      <span className="mono" style={s.path}>
        {doc.path}
      </span>
      <DocTypeBadge type={doc.type} />
      <span style={s.tokens}>{t("tokens", { count: doc.tokens })}</span>
      <span style={s.attached} role="group" aria-label={t("reader.attachedTo")}>
        {attached.length === 0 ? (
          <span style={s.none}>{t("notAttached")}</span>
        ) : (
          attached.map((o) => (
            <Badge key={`${o.kind}:${o.id}`} icon={o.kind === "agent" ? "Cpu" : "Sparkles"}>
              {o.name}
            </Badge>
          ))
        )}
      </span>
    </div>
  );
}
