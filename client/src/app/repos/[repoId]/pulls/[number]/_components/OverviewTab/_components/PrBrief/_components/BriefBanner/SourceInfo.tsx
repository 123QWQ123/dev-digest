/* SourceInfo — focusable info icon whose tooltip says which review the verdict comes from.
   Hand-rolled (the UI kit has no tooltip): shown on hover or keyboard focus, Esc closes. */
"use client";

import React from "react";
import { Icon } from "@devdigest/ui";
import { s } from "./styles";

export function SourceInfo({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  return (
    <span
      style={s.infoWrap}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        style={s.infoBtn}
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        <Icon.Info size={14} />
      </button>
      {open && (
        <span role="tooltip" id={id} style={s.tooltip}>
          {text}
        </span>
      )}
    </span>
  );
}
