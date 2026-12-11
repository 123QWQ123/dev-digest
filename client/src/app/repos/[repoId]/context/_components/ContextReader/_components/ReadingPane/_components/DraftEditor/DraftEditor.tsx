"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { s } from "./styles";

/** Edit textarea: labelled, with the "saved to the local clone, resync discards" notice as its description. */
export function DraftEditor({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const t = useTranslations("context.reader");
  const id = React.useId();
  return (
    <div style={s.wrap}>
      <label htmlFor={`${id}-area`} style={s.label}>
        {t("editLabel")}
      </label>
      <p id={`${id}-notice`} style={s.notice}>
        {t("editNotice")}
      </p>
      <textarea
        id={`${id}-area`}
        className="mono"
        aria-describedby={`${id}-notice`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        style={s.area}
      />
    </div>
  );
}
