"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { DocTypeBadge } from "@/components/project-context";
import type { SpecFile } from "@/lib/types";
import { s } from "./styles";

/** Meta line under the title row: full path (wrapped), type and the document's token count. */
export function PaneToolbar({ doc }: { doc: SpecFile }) {
  const t = useTranslations("context");
  return (
    <div style={s.bar}>
      <span className="mono" style={s.path}>
        {doc.path}
      </span>
      <DocTypeBadge type={doc.type} />
      <span style={s.tokens}>{t("tokens", { count: doc.tokens })}</span>
    </div>
  );
}
