/* hooks/blast.ts — React Query hooks for M4 Blast Radius on the Overview tab:
     GET /pulls/:id/blast    → BlastRadiusReport (precomputed repo-intel index, no model)
     GET /pulls/:id/history  → PrHistoryReport   (prior PRs; one cached GitHub request)
   plus the Resync flow for a degraded index (POST /repos/:id/resync, then poll index-state). */
"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BlastRadiusReport, PrHistoryReport } from "@devdigest/shared";
import { api } from "../api";
import { queryKeys } from "./keys";
import { useRepoIntelStatus, useResyncRepoIntel } from "./repo-intel";

const BLAST_STALE_MS = 60_000;
const HISTORY_STALE_MS = 10 * 60_000;
/** How long to wait for a resync to write a new index row before giving up. */
const RESYNC_TIMEOUT_MS = 180_000;

export function usePrBlast(prId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.prBlast(prId),
    queryFn: () => api.get<BlastRadiusReport>(`/pulls/${prId}/blast`),
    enabled: !!prId,
    staleTime: BLAST_STALE_MS,
  });
}

export function usePrHistory(prId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.prHistory(prId),
    queryFn: () => api.get<PrHistoryReport>(`/pulls/${prId}/history`),
    enabled: !!prId,
    staleTime: HISTORY_STALE_MS,
  });
}

export type BlastResyncPhase = "idle" | "running" | "done" | "timeout" | "error";

/** Resync → poll `index-state` until `updatedAt` advances (≤180 s), then refresh the blast report + index state. */
export function useBlastResync(repoId: string | null | undefined, prId: string | null | undefined) {
  const qc = useQueryClient();
  const resync = useResyncRepoIntel(repoId);
  const [wait, setWait] = useState<{ baseline: string | null } | null>(null);
  const [phase, setPhase] = useState<BlastResyncPhase>("idle");
  const status = useRepoIntelStatus(repoId, wait !== null);
  const updatedAt = status.data?.updatedAt ?? null;

  const { mutateAsync } = resync;
  const baselineNow = updatedAt;
  const start = useCallback(async () => {
    setPhase("running");
    try {
      await mutateAsync();
      setWait({ baseline: baselineNow });
    } catch {
      setPhase("error");
    }
  }, [mutateAsync, baselineNow]);

  // Synchronises with the polled server state and a deadline (external systems), not derived state.
  useEffect(() => {
    if (!wait) return;
    const finish = (next: BlastResyncPhase) => {
      setWait(null);
      setPhase(next);
      qc.invalidateQueries({ queryKey: queryKeys.prBlast(prId) });
      qc.invalidateQueries({ queryKey: queryKeys.repoIntelState(repoId) });
    };
    if (updatedAt !== null && updatedAt !== wait.baseline) {
      finish("done");
      return;
    }
    const timer = setTimeout(() => finish("timeout"), RESYNC_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [wait, updatedAt, qc, prId, repoId]);

  return { phase, start, isRunning: phase === "running" };
}
