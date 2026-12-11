/* hooks/context.ts — React Query hooks for Project Context (repo docs attached
   to agents and skills). Invalidation lives here, never in pages. */
"use client";

import React from "react";
import { hashKey, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { ApiError } from "../api-error";
import type {
  ContextAttachmentSet,
  ContextOwnerKind,
  ContextReindexResponse,
  ContextSyncState,
  SpecFile,
} from "../types";
import { queryKeys } from "./keys";

/** How often the sync state is re-read while a resync job is queued or running. */
export const SYNC_POLL_MS = 2000;

export function useContextFiles(repoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.context(repoId),
    queryFn: () => api.get<SpecFile[]>(`/repos/${repoId}/context`),
    enabled: !!repoId,
    retry: false,
  });
}

/** One document with its full text (Preview). Only fetched while `path` is set. */
export function useContextFile(repoId: string | null | undefined, path: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.contextFile(repoId, path),
    queryFn: () => api.get<SpecFile>(`/repos/${repoId}/context/file?path=${encodeURIComponent(path ?? "")}`),
    enabled: !!repoId && !!path,
    retry: false,
    // Switching back to a document shows the cached text with no request; a finished
    // resync invalidates `contextFilesAll`, which refreshes it.
    staleTime: Infinity,
  });
}

/** Poll while a resync job is active, stop otherwise. */
export function syncPollInterval(state: ContextSyncState | undefined): number | false {
  const status = state?.job?.status;
  return status === "queued" || status === "running" ? SYNC_POLL_MS : false;
}

/** Last clone sync (time + HEAD SHA) and the newest resync job of the repo, from any route. */
export function useContextSyncState(repoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.contextSync(repoId),
    queryFn: () => api.get<ContextSyncState>(`/repos/${repoId}/context/sync`),
    enabled: !!repoId,
    retry: false,
    refetchInterval: (query) => syncPollInterval(query.state.data),
  });
}

/** Start (or join) the repo's resync job. Body-less POST: 202 `{ job_id, joined }`. */
export function useReindexContext(repoId: string | null | undefined) {
  return useMutation({
    mutationFn: () => api.post<ContextReindexResponse>(`/repos/${repoId}/context/reindex`),
  });
}

export type ContextResyncPhase = "idle" | "running" | "error" | "throttled";
type ResyncOutcome = { kind: "error" } | { kind: "throttled"; retryAfterS: number };

function retryAfterOf(error: unknown): number | null {
  if (!(error instanceof ApiError) || error.status !== 429 || error.code !== "reindex_throttled") return null;
  const seconds = (error.details as { retry_after_s?: unknown } | undefined)?.retry_after_s;
  return typeof seconds === "number" && seconds > 0 ? seconds : 1;
}

/**
 * Resync orchestration for the Project Context page. "Running" is a job we started/joined OR one
 * the polled sync state reports as queued/running (started elsewhere, or before a reload). When
 * that job turns `done` the list, the document texts, the attachments and the sync state are
 * invalidated; `failed` or a request error is the `error` phase; a 429 is `throttled`.
 */
export function useContextResync(repoId: string | null | undefined) {
  const qc = useQueryClient();
  const sync = useContextSyncState(repoId);
  const reindex = useReindexContext(repoId);
  const [watched, setWatched] = React.useState<string | null>(null);
  const [outcome, setOutcome] = React.useState<ResyncOutcome | null>(null);
  const seenActive = React.useRef<string | null>(null);

  const job = sync.data?.job ?? null;
  const jobId = job?.id ?? null;
  const jobStatus = job?.status ?? null;

  // Synchronises with the polled job state (external system): detects a watched or observed
  // job reaching a terminal status exactly once.
  React.useEffect(() => {
    if (!jobId) return;
    if (jobStatus === "queued" || jobStatus === "running") {
      seenActive.current = jobId;
      return;
    }
    if (seenActive.current !== jobId && watched !== jobId) return;
    seenActive.current = null;
    setWatched(null);
    if (jobStatus === "done") {
      void qc.invalidateQueries({ queryKey: queryKeys.context(repoId) });
      void qc.invalidateQueries({ queryKey: queryKeys.contextFilesAll(repoId) });
      void qc.invalidateQueries({ queryKey: queryKeys.contextAttachmentsAll(repoId) });
      void qc.invalidateQueries({ queryKey: queryKeys.contextSync(repoId) });
    } else {
      setOutcome({ kind: "error" });
    }
  }, [jobId, jobStatus, watched, qc, repoId]);

  const { mutate } = reindex;
  const start = React.useCallback(() => {
    setOutcome(null);
    mutate(undefined, {
      onSuccess: (res) => {
        setWatched(res.job_id);
        void qc.invalidateQueries({ queryKey: queryKeys.contextSync(repoId) });
      },
      onError: (error) => {
        const retryAfterS = retryAfterOf(error);
        setOutcome(retryAfterS === null ? { kind: "error" } : { kind: "throttled", retryAfterS });
      },
    });
  }, [mutate, qc, repoId]);

  const jobActive = jobStatus === "queued" || jobStatus === "running";
  const running = reindex.isPending || watched !== null || jobActive;
  const phase: ContextResyncPhase = running ? "running" : (outcome?.kind ?? "idle");

  return {
    phase,
    retryAfterS: outcome?.kind === "throttled" ? outcome.retryAfterS : null,
    start,
    lastSync: { at: sync.data?.last_synced_at ?? null, sha: sync.data?.last_synced_sha ?? null },
  };
}

/**
 * Save an edited document to the repo's local clone (Edit tab, SPEC-05 rev 3). On success the
 * document's cached text is replaced by the saved one, and the list and attachment sets (token
 * counts) are refetched.
 */
export function useSaveContextFile(repoId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; content: string }) =>
      api.put<SpecFile>(`/repos/${repoId}/context/file`, input),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys.contextFile(repoId, data.path), data);
      void qc.invalidateQueries({ queryKey: queryKeys.context(repoId) });
      void qc.invalidateQueries({ queryKey: queryKeys.contextAttachmentsAll(repoId) });
    },
  });
}

export function useContextAttachments(
  repoId: string | null | undefined,
  kind: ContextOwnerKind,
  ownerId: string | null | undefined,
) {
  return useQuery({
    queryKey: queryKeys.contextAttachments(repoId, kind, ownerId),
    queryFn: () => api.get<ContextAttachmentSet>(`/repos/${repoId}/context/attachments/${kind}/${ownerId}`),
    enabled: !!repoId && !!ownerId,
    retry: false,
  });
}

/**
 * Replace the ordered attachment set. Optimistic; when the last pending save fails the owner's
 * entry is refetched (the server set is the truth, no client snapshot). Saves for one owner run one at a time (mutation scope), and neither a
 * response nor a refetch touches the owner's cache entry while a newer save is still pending.
 */
export function useSetContextAttachments(
  repoId: string | null | undefined,
  kind: ContextOwnerKind,
  ownerId: string | null | undefined,
) {
  const qc = useQueryClient();
  const key = queryKeys.contextAttachments(repoId, kind, ownerId);
  const mutationKey = [...key, "save"] as const;
  // The finishing mutation counts itself, so "1" means no newer save is pending.
  const isLastSave = () => qc.isMutating({ mutationKey }) <= 1;
  return useMutation({
    mutationKey,
    scope: { id: mutationKey.join(":") },
    mutationFn: (input: { paths: string[]; optimistic: ContextAttachmentSet }) =>
      api.put<ContextAttachmentSet>(`/repos/${repoId}/context/attachments/${kind}/${ownerId}`, { paths: input.paths }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData(key, input.optimistic);
    },
    onError: () => {
      // Not while a newer save is pending: its own outcome decides what the cache shows.
      if (isLastSave()) qc.invalidateQueries({ queryKey: key });
    },
    onSuccess: (data) => {
      const last = isLastSave();
      if (last) qc.setQueryData(key, data);
      // `attached_to` on the list, and other owners' effective sets, change too. While a newer
      // save is pending the owner's own entry is not refetched (it would return the older set).
      qc.invalidateQueries({ queryKey: queryKeys.context(repoId) });
      const own = hashKey(key);
      qc.invalidateQueries({
        queryKey: queryKeys.contextAttachmentsAll(repoId),
        predicate: (q) => last || q.queryHash !== own,
      });
    },
  });
}
