/* BriefSkeleton — placeholder in the shape of the banner, a couple of risk rows and the focus card. */
"use client";

import React from "react";
import { Skeleton } from "@devdigest/ui";
import { s } from "./styles";

export function BriefSkeleton() {
  return (
    <div style={s.wrap} aria-hidden="true" data-testid="brief-skeleton">
      <Skeleton height={96} />
      <div style={s.rows}>
        <Skeleton height={44} />
        <Skeleton height={44} />
      </div>
      <Skeleton height={72} />
    </div>
  );
}
