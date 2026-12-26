import { Suspense } from "react";
import { Skeleton } from "@devdigest/ui/primitives";
import { AgentPerformanceView } from "./_components/AgentPerformanceView";

/* Route: /agent-performance. Thin entry — Suspense is required because the view reads `?period=`. */
export default function AgentPerformancePage() {
  return (
    <Suspense fallback={<Skeleton height={96} />}>
      <AgentPerformanceView />
    </Suspense>
  );
}
