"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { SpecFile } from "@/lib/types";
import { s } from "./styles";

/** "Used by N agents" with the names of the agents / skills the document is attached to, or "Not attached". */
export function UsedBy({ doc }: { doc: SpecFile }) {
  const t = useTranslations("context");
  const attached = doc.attached_to ?? [];
  const agents = attached.filter((o) => o.kind === "agent").length;
  return (
    <span style={s.wrap} role="group" aria-label={t("reader.attachedTo")}>
      <Icon.Cpu size={13} />
      <span>{t("reader.usedBy", { count: agents })}</span>
      {attached.length === 0 ? (
        <>
          <span aria-hidden="true">·</span>
          <span style={s.none}>{t("notAttached")}</span>
        </>
      ) : (
        attached.map((o) => (
          <React.Fragment key={`${o.kind}:${o.id}`}>
            <span aria-hidden="true">·</span>
            <span style={s.name}>{o.name}</span>
          </React.Fragment>
        ))
      )}
    </span>
  );
}
