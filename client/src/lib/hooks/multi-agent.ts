/* hooks/multi-agent.ts — React Query hooks for the multi-agent review (start a fan-out run, read its results). */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { MultiAgentRun, ReviewRunResponse } from "@devdigest/shared";
import { queryKeys } from "./keys";

/** Poll interval while any agent column is still running (server status is the source of truth). */
const RUNNING_POLL_MS = 3000;

export interface StartMultiRunInput {
  prId: string;
  agentIds: string[];
}

/** Start one run per selected agent; the response carries `multi_run_id` for the results route. */
export function useStartMultiRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ prId, agentIds }: StartMultiRunInput) =>
      api.post<ReviewRunResponse>(`/pulls/${prId}/review`, { agentIds }),
    onSuccess: (_d, { prId }) => {
      qc.invalidateQueries({ queryKey: queryKeys.multiRunAll() });
      qc.invalidateQueries({ queryKey: queryKeys.reviews(prId) });
      qc.invalidateQueries({ queryKey: queryKeys.prActiveRuns(prId) });
      qc.invalidateQueries({ queryKey: queryKeys.prRuns(prId) });
      qc.invalidateQueries({ queryKey: queryKeys.prSmartDiff(prId) });
      // A run derives the PR intent when it is missing or stale.
      qc.invalidateQueries({ queryKey: queryKeys.prIntent(prId) });
    },
  });
}

/** One multi-agent run; refetches every 3 s while any column is `running`. */
export function useMultiRun(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.multiRun(id),
    queryFn: () => api.get<MultiAgentRun>(`/multi-agent-runs/${id}`),
    enabled: !!id,
    refetchInterval: (query) =>
      query.state.data?.columns.some((c) => c.status === "running") ? RUNNING_POLL_MS : false,
  });
}

/** Latest multi-agent run of the workspace, or of one PR when `prId` is given; `null` when none. */
export function useLatestMultiRun(prId?: string | null) {
  return useQuery({
    queryKey: queryKeys.multiRunLatest(prId),
    queryFn: () =>
      api.get<MultiAgentRun | null>(`/multi-agent-runs/latest${prId ? `?pr_id=${encodeURIComponent(prId)}` : ""}`),
  });
}
