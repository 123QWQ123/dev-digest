/* BriefNote — a "this input is not available" note shown inside a live Intent / Blast radius card. */
"use client";

import React from "react";
import { Icon } from "@devdigest/ui";
import { s } from "./styles";

export function BriefNote({ children }: { children: React.ReactNode }) {
  return (
    <div role="note" style={s.note}>
      <Icon.Info size={13} />
      {children}
    </div>
  );
}
