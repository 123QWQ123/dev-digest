/* hooks/brief.ts — React Query hooks for the PR Brief (GET/POST /pulls/:id/brief).
   Generation is synchronous on the server; a 409 `brief_in_progress` means another request is
   already generating, so the hook never resends: it polls the stored brief until a newer one
   appears or WAIT_TIMEOUT_MS passes. */
"use client";

import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PrBriefRecord } from "@devdigest/shared";
import { api } from "../api";
import { ApiError } from "../api-error";
import { queryKeys } from "./keys";

/** How often the stored brief is re-read while another generation is running. */
export const WAIT_POLL_MS = 2_000;
/** Longest we follow someone else's generation before falling back to the stored state. */
export const WAIT_TIMEOUT_MS = 120_000;

/** Is `brief` newer than the generation time we started waiting at ('' = nothing was stored)? */
function isNewer(brief: PrBriefRecord | null | undefined, since: string): boolean {
  if (!brief) return false;
  if (since === "") return true;
  return Date.parse(brief.generated_at) > Date.parse(since);
}

/** The stored brief; `null` = never generated. `pollUntilAfter` (a generated_at, '' for none) re-reads every 2 s until a newer brief arrives. */
export function usePrBrief(prId: string | null | undefined, opts: { pollUntilAfter?: string } = {}) {
  const { pollUntilAfter } = opts;
  return useQuery({
    queryKey: queryKeys.prBrief(prId),
    queryFn: () => api.get<PrBriefRecord | null>(`/pulls/${prId}/brief`),
    enabled: !!prId,
    refetchInterval: (q) =>
      pollUntilAfter === undefined || isNewer(q.state.data, pollUntilAfter) ? false : WAIT_POLL_MS,
  });
}

/** Generate / regenerate. The result replaces the cached brief; the PR list (cost rollup) is refreshed. */
export function useGenerateBrief(prId: string | null | undefined, repoId: string | null | undefined) {
  const qc = useQueryClient();
  const [waiting, setWaiting] = React.useState<{ since: string } | null>(null);
  const stored = usePrBrief(prId, { pollUntilAfter: waiting?.since });

  const mutation = useMutation({
    mutationFn: () => api.post<PrBriefRecord>(`/pulls/${prId}/brief`),
    onSuccess: (brief) => {
      setWaiting(null);
      qc.setQueryData(queryKeys.prBrief(prId), brief);
      void qc.invalidateQueries({ queryKey: queryKeys.pulls(repoId) });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        const known = qc.getQueryData<PrBriefRecord | null>(queryKeys.prBrief(prId));
        setWaiting({ since: known?.generated_at ?? "" });
      }
    },
  });

  // Follow the other generation for at most WAIT_TIMEOUT_MS.
  React.useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(null), WAIT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const isWaiting = waiting != null && !isNewer(stored.data, waiting.since);
  const error = mutation.error instanceof ApiError && mutation.error.status === 409 ? null : mutation.error;
  return {
    generate: () => mutation.mutate(),
    /** Our POST is in flight, or we are following another generation (409). */
    isGenerating: mutation.isPending || isWaiting,
    /** The last POST failure other than 409 (409 is a state, not an error). */
    error,
  };
}
