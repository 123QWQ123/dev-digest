/* hooks/smart-diff.ts — React Query hook for the M3 Smart Diff (changed files grouped
   by role + the lines the latest review round flagged). Server-side, no model call. */
"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import type { SmartDiffResponse } from "@devdigest/shared";
import { queryKeys } from "./keys";

export function useSmartDiff(prId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.prSmartDiff(prId),
    queryFn: () => api.get<SmartDiffResponse>(`/pulls/${prId}/smart-diff`),
    enabled: !!prId,
  });
}
