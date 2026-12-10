/* DocTypeBadge — specs / docs / insights chip, shared by the Project Context page
   and the agent / skill Context tabs. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { ContextDocType } from "@/lib/types";

const TYPE_COLOR: Record<ContextDocType, string> = {
  specs: "var(--accent)",
  docs: "var(--ok)",
  insights: "var(--warn)",
};

export function DocTypeBadge({ type }: { type: ContextDocType }) {
  const t = useTranslations("context");
  return (
    <Badge color={TYPE_COLOR[type]} mono>
      {t(`type.${type}`)}
    </Badge>
  );
}
