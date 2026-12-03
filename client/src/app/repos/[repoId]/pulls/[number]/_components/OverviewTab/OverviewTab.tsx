"use client";

import React from "react";
import { IntentCard } from "./_components/IntentCard";

interface OverviewTabProps {
  prId: string | null;
}

/* The raw PR description is intentionally not shown: it is an intent source
   (see the card's chips) and the full text is one click away via "View on GitHub". */
export function OverviewTab({ prId }: OverviewTabProps) {
  return <IntentCard prId={prId} />;
}
