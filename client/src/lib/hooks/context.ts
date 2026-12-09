/* hooks/context.ts — React Query hooks for Project Context (repo docs attached
   to agents and skills). Invalidation lives here, never in pages. */
"use client";

import { useRef } from "react";
import { hashKey, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { ContextAttachmentSet, ContextOwnerKind, SpecFile } from "../types";
import { queryKeys } from "./keys";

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
 * Replace the ordered attachment set. Optimistic; a failed final save restores the last
 * server-confirmed set. Saves for one owner run one at a time (mutation scope), and neither a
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
  // Last server-confirmed set: the snapshot before the first save of a burst, then each response.
  const confirmed = useRef<ContextAttachmentSet | undefined>(undefined);
  const burstOpen = useRef(false);
  return useMutation({
    mutationKey,
    scope: { id: mutationKey.join(":") },
    mutationFn: (input: { paths: string[]; optimistic: ContextAttachmentSet }) =>
      api.put<ContextAttachmentSet>(`/repos/${repoId}/context/attachments/${kind}/${ownerId}`, { paths: input.paths }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: key });
      // The first save of a burst sees the server set; later ones see an optimistic write.
      if (!burstOpen.current) {
        burstOpen.current = true;
        confirmed.current = qc.getQueryData<ContextAttachmentSet>(key);
      }
      qc.setQueryData(key, input.optimistic);
    },
    onError: () => {
      if (confirmed.current && isLastSave()) qc.setQueryData(key, confirmed.current);
    },
    onSettled: () => {
      if (isLastSave()) burstOpen.current = false;
    },
    onSuccess: (data) => {
      confirmed.current = data;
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
