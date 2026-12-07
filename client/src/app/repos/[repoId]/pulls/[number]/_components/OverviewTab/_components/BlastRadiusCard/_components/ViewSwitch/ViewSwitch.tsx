"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { BlastView } from "../../constants";
import { s } from "./styles";

const VIEWS: readonly BlastView[] = ["tree", "graph"];

export function ViewSwitch({ view, onChange }: { view: BlastView; onChange: (v: BlastView) => void }) {
  const t = useTranslations("blast");
  return (
    <div style={s.group}>
      {VIEWS.map((v) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => onChange(v)} style={s.button(view === v)}>
          {t(`view.${v}`)}
        </button>
      ))}
    </div>
  );
}
