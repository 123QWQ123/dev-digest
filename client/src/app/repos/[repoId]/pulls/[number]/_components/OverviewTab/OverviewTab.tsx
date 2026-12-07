"use client";

import React from "react";
import { BlastRadiusCard } from "./_components/BlastRadiusCard";
import { IntentCard } from "./_components/IntentCard";

interface OverviewTabProps {
  prId: string | null;
  repoId: string;
  repoFullName: string | null;
  headSha: string;
}

const LAYOUT = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 24, alignItems: "start" } as const;

/* The raw PR description is intentionally not shown: it is an intent source
   (see the card's chips) and the full text is one click away via "View on GitHub".
   Two columns: Intent | Blast radius (stacks on narrow screens). */
export function OverviewTab({ prId, repoId, repoFullName, headSha }: OverviewTabProps) {
  return (
    <div style={LAYOUT}>
      <IntentCard prId={prId} />
      <BlastRadiusCard prId={prId} repoId={repoId} repoFullName={repoFullName} headSha={headSha} />
    </div>
  );
}
