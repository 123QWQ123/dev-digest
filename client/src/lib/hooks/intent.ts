/* hooks/intent.ts — React Query hooks for the M3 intent layer (the derived
   "why does this PR exist" shown on the Overview tab). */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { PrIntent } from "@devdigest/shared";
import { queryKeys } from "./keys";

/** The stored intent; `null` = never derived. */
export function usePrIntent(prId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.prIntent(prId),
    queryFn: () => api.get<PrIntent | null>(`/pulls/${prId}/intent`),
    enabled: !!prId,
  });
}

/** Derive (`{}`) or re-derive (`{ force: true }`). Synchronous on the server; the result replaces the cache. */
export function useDeriveIntent(prId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { force?: boolean }) => api.post<PrIntent>(`/pulls/${prId}/intent`, input),
    onSuccess: (intent) => qc.setQueryData(queryKeys.prIntent(prId), intent),
  });
}
