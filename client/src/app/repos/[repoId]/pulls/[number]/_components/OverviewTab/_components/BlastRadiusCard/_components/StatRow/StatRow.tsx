"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { BlastStats } from "@devdigest/shared";
import { s } from "./styles";

const STAT_KEYS = ["symbols", "callers", "endpoints", "crons"] as const;

export function StatRow({ stats }: { stats: BlastStats }) {
  const t = useTranslations("blast");
  return (
    <dl style={s.row}>
      {STAT_KEYS.map((k) => (
        <div key={k} style={s.item}>
          <dd style={s.value}>{stats[k]}</dd>
          <dt style={s.label}>{t(`stat.${k}`)}</dt>
        </div>
      ))}
    </dl>
  );
}
