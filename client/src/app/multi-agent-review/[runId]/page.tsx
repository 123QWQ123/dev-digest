import { Suspense } from "react";
import { Skeleton } from "@devdigest/ui/primitives";
import { MultiRunView } from "../_components/MultiRunView";

/* Route: /multi-agent-review/:runId. Thin entry — Suspense is required because the view reads `?trace=`. */
export default async function MultiRunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  return (
    <Suspense fallback={<Skeleton height={96} />}>
      <MultiRunView runId={runId} />
    </Suspense>
  );
}
