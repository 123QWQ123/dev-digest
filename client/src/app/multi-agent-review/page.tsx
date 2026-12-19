import { Suspense } from "react";
import { Skeleton } from "@devdigest/ui/primitives";
import { MultiAgentLanding } from "./_components/MultiAgentLanding";

/* Route: /multi-agent-review. Thin entry — Suspense is required because the landing reads `?new=1`. */
export default function MultiAgentReviewPage() {
  return (
    <Suspense fallback={<Skeleton height={96} />}>
      <MultiAgentLanding />
    </Suspense>
  );
}
