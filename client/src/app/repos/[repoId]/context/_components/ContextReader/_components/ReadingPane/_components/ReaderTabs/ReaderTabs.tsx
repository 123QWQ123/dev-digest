/* ReaderTabs — WAI-ARIA tabs (role=tablist/tab/tabpanel, roving tabindex, arrow / Home / End
   keys). The kit's `Tabs` has none of that, and the kit is not forked. */
"use client";

import React from "react";
import { s } from "./styles";

export type ReaderTab = { id: string; label: string; disabled?: boolean };

export function ReaderTabs({
  tabs,
  value,
  onChange,
  label,
  leading,
  trailing,
  children,
}: {
  tabs: ReaderTab[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  /** Shown before the tabs in the same row (e.g. the file name). */
  leading?: React.ReactNode;
  /** Shown at the end of the row (e.g. "Used by"). */
  trailing?: React.ReactNode;
  children: React.ReactNode;
}) {
  const base = React.useId();
  const refs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const enabled = tabs.filter((tab) => !tab.disabled);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const at = enabled.findIndex((tab) => tab.id === value);
    let next: number;
    if (e.key === "ArrowRight") next = (at + 1) % enabled.length;
    else if (e.key === "ArrowLeft") next = (at - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    else return;
    e.preventDefault();
    const target = enabled[next];
    if (!target) return;
    onChange(target.id);
    refs.current[target.id]?.focus();
  };

  return (
    <div style={s.wrap}>
      <div style={s.bar}>
        {leading}
        <div role="tablist" aria-label={label} style={s.list} onKeyDown={onKeyDown}>
          {tabs.map((tab) => {
            const active = tab.id === value;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  refs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                id={`${base}-tab-${tab.id}`}
                aria-selected={active}
                aria-controls={`${base}-panel`}
                tabIndex={active ? 0 : -1}
                disabled={tab.disabled}
                style={s.tab(active, !!tab.disabled)}
                onClick={() => onChange(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {trailing && <div style={s.trailing}>{trailing}</div>}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${value}`} style={s.panel}>
        {children}
      </div>
    </div>
  );
}
