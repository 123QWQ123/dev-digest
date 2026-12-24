/* hooks/ci.ts — React Query hooks for Export to CI (SPEC-09): wizard (preview / install / zip),
   the agent's installations and the CI Runs list. Runs are pulled from GitHub on refresh (D1),
   never pushed to the API. Invalidation lives here, never in pages. */
"use client";

import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  CiInstallInputBody,
  CiInstallResult,
  CiInstallationRow,
  CiOptionsBody,
  CiPreview,
  CiRefreshResult,
  CiRunRow,
  CiZip,
} from "@devdigest/shared";
import { api } from "../api";
import { queryKeys } from "./keys";

/** Stored CI runs, newest first; `agentId` narrows them to one agent (CI tab). */
export function useCiRuns({ agentId, limit }: { agentId?: string | null; limit: number }) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (agentId) params.set("agent_id", agentId);
  return useQuery({
    queryKey: [...queryKeys.ciRuns(agentId), limit],
    queryFn: () => api.get<CiRunRow[]>(`/ci/runs?${params.toString()}`),
    retry: false,
  });
}

/** Where the agent is installed. */
export function useCiInstallations(agentId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.ciInstallations(agentId),
    queryFn: () => api.get<CiInstallationRow[]>(`/agents/${agentId}/ci/installations`),
    enabled: !!agentId,
    retry: false,
  });
}

/** Generated files + provider / runner flags (no GitHub call). */
export function useCiPreview(agentId: string) {
  return useMutation({
    mutationFn: (body: CiOptionsBody) => api.post<CiPreview>(`/agents/${agentId}/ci/preview`, body),
  });
}

/** Opens (or reuses) the PR on GitHub and records the installation. */
export function useCiInstall(agentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CiInstallInputBody) => api.post<CiInstallResult>(`/agents/${agentId}/ci/install`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ciInstallations(agentId) }),
  });
}

/** The same files as a zip (no GitHub call). */
export function useCiZip(agentId: string) {
  return useMutation({
    mutationFn: (body: CiInstallInputBody) => api.post<CiZip>(`/agents/${agentId}/ci/zip`, body),
  });
}

/** Pulls finished runs from GitHub; refreshes the runs lists, installations (latest verdict) and stats. */
export function useCiRefresh() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<CiRefreshResult>("/ci/refresh"),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.ciRuns() });
      void qc.invalidateQueries({ queryKey: ["ci-installations"] });
      void qc.invalidateQueries({ queryKey: queryKeys.agentStatsAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.agentPerfAll() });
    },
  });
}

/** Refreshes once per mount (D1: on open + the Refresh button). Returns the mutation for the button and its result. */
export function useCiRefreshOnOpen() {
  const refresh = useCiRefresh();
  const fired = React.useRef(false);
  React.useEffect(() => {
    // Syncs the stored runs with GitHub when the page opens; the ref survives StrictMode's double effect.
    if (fired.current) return;
    fired.current = true;
    refresh.mutate();
  }, [refresh]);
  return refresh;
}

/** Saves a base64 zip through a temporary `<a download>` (browser-only). */
export function downloadBase64Zip(filename: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
