/* hooks/context.ts — React Query hooks for Project Context (repo docs attached
   to agents and skills). Invalidation lives here, never in pages. */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
 * Replace the ordered attachment set. Optimistic; a failed save restores the previous set.
 * Saves for one owner run one at a time (mutation scope), and a response never overwrites the
 * cache while a newer save for the same owner is still in flight.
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
      const previous = qc.getQueryData<ContextAttachmentSet>(key);
      qc.setQueryData(key, input.optimistic);
      return { previous };
    },
    onError: (_e, _input, ctx) => {
      if (ctx?.previous && isLastSave()) qc.setQueryData(key, ctx.previous);
    },
    onSuccess: (data) => {
      if (isLastSave()) qc.setQueryData(key, data);
      // `attached_to` on the list, and other owners' effective sets, change too.
      qc.invalidateQueries({ queryKey: queryKeys.context(repoId) });
      qc.invalidateQueries({ queryKey: queryKeys.contextAttachmentsAll(repoId) });
    },
  });
}
