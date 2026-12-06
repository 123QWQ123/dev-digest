/* BlastTree — one collapsible row per changed symbol: callers (file:line → GitHub, caller
   function on the right) and, separately, the endpoints (blue/globe) and cron jobs (amber/clock)
   that depend on it. The caller cap shown comes from the response, never a constant here. */
"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import type { DownstreamImpactReport } from "@devdigest/shared";
import { Badge, Icon, MonoLink } from "@devdigest/ui";
import { callerHref, groupKey } from "../../helpers";
import { s } from "./styles";

interface BlastTreeProps {
  groups: DownstreamImpactReport[];
  limit: number;
  repoFullName: string | null;
  indexedSha: string | null;
  headSha: string;
}

export function BlastTree({ groups, limit, repoFullName, indexedSha, headSha }: BlastTreeProps) {
  const t = useTranslations("blast");
  // The top-ranked symbol starts open; the rest are collapsed.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(groups[0] ? [groupKey(groups[0])] : []));
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <ul style={s.list}>
      {groups.map((g) => {
        const key = groupKey(g);
        const isOpen = open.has(key);
        return (
          <li key={key} style={s.group}>
            <button type="button" aria-expanded={isOpen} onClick={() => toggle(key)} style={s.head}>
              <Icon.ChevronDown size={14} style={s.chevron(isOpen)} />
              <span style={s.symbol}>{g.symbol}</span>
              <span style={s.file}>{g.file}</span>
              <span style={s.count}>{t("callerCount", { count: g.callers.length })}</span>
            </button>
            {isOpen && (
              <div style={s.body}>
                <ul style={s.callers}>
                  {g.callers.map((c) => {
                    const href = callerHref(repoFullName, indexedSha, headSha, c.file, c.line);
                    return (
                      <li key={`${c.file}::${c.name}`} style={s.caller}>
                        {href ? (
                          <MonoLink href={href}>
                            {c.file}:{c.line}
                          </MonoLink>
                        ) : (
                          <span style={s.plain}>
                            {c.file}:{c.line}
                          </span>
                        )}
                        <span style={s.callerName}>{c.name}</span>
                      </li>
                    );
                  })}
                </ul>
                {(g.endpoints_affected.length > 0 || g.crons_affected.length > 0) && (
                  <div style={s.chips}>
                    {g.endpoints_affected.map((e) => (
                      <Badge key={`e:${e}`} mono color="var(--info)" bg="var(--info-bg)" icon="Globe">
                        {e}
                      </Badge>
                    ))}
                    {g.crons_affected.map((c) => (
                      <Badge key={`c:${c}`} mono color="var(--warn)" bg="var(--warn-bg)" icon="Clock">
                        {c}
                      </Badge>
                    ))}
                  </div>
                )}
                {g.truncated && <div style={s.caption}>{t("truncated", { count: limit })}</div>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
