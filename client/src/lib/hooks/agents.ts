/* hooks/agents.ts — React Query hooks for the A2 Agents tab + Agent Editor. */
"use client";

import { keepPreviousData, useInfiniteQuery, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type {
  Agent,
  AgentPerf,
  AgentRunHistoryPage,
  AgentStats,
  ModelInfo,
  Provider,
  ReviewStrategy,
  StatsPeriod,
} from "@devdigest/shared";
import { previousPeriodOf, queryKeys } from "./keys";

export function useAgents() {
  return useQuery({
    queryKey: queryKeys.agents(),
    queryFn: () => api.get<Agent[]>("/agents"),
  });
}

export function useAgent(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.agent(id),
    queryFn: () => api.get<Agent>(`/agents/${id}`),
    enabled: !!id,
  });
}

/** Stats tab: run/finding aggregates of the period + score trend. */
export function useAgentStats(id: string | null | undefined, period: StatsPeriod) {
  return useQuery({
    queryKey: queryKeys.agentStats(id, period),
    queryFn: () => api.get<AgentStats>(`/agents/${id}/stats?period=${period}`),
    enabled: !!id,
    placeholderData: previousPeriodOf<AgentStats>(id),
  });
}

/** Stats tab: counted runs of the period, newest first, one page per `fetchNextPage`. */
export function useAgentRunHistory(id: string | null | undefined, period: StatsPeriod) {
  return useInfiniteQuery({
    queryKey: queryKeys.agentStatsRuns(id, period),
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ period });
      if (pageParam) params.set("cursor", pageParam);
      return api.get<AgentRunHistoryPage>(`/agents/${id}/stats/runs?${params.toString()}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: !!id,
  });
}

/** Agent Performance page: every agent of the workspace over the period. */
export function useAgentPerformance(period: StatsPeriod) {
  return useQuery({
    queryKey: queryKeys.agentPerf(period),
    queryFn: () => api.get<AgentPerf>(`/agents/performance?period=${period}`),
    // One page per workspace: the previous period stays on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export interface CreateAgentInput {
  name: string;
  description?: string;
  provider: Provider;
  model: string;
  system_prompt: string;
  output_schema?: unknown;
  strategy?: ReviewStrategy;
  enabled?: boolean;
}

export function useCreateAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAgentInput) => api.post<Agent>("/agents", input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.agents() }),
  });
}

export interface UpdateAgentInput {
  id: string;
  patch: Partial<
    Pick<
      Agent,
      | "name"
      | "description"
      | "provider"
      | "model"
      | "system_prompt"
      | "output_schema"
      | "strategy"
      | "ci_fail_on"
      | "repo_intel"
      | "enabled"
    >
  >;
}

export function useUpdateAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: UpdateAgentInput) => api.put<Agent>(`/agents/${id}`, patch),
    onSuccess: (data, { id, patch }) => {
      qc.invalidateQueries({ queryKey: queryKeys.agents() });
      qc.invalidateQueries({ queryKey: queryKeys.agentPerfAll() });
      // The stats carry nothing of the agent but its name.
      if (patch.name !== undefined) qc.invalidateQueries({ queryKey: queryKeys.agentStatsOf(id) });
      qc.setQueryData(queryKeys.agent(data.id), data);
    },
  });
}

export function useDeleteAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/agents/${id}`),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: queryKeys.agents() });
      qc.invalidateQueries({ queryKey: queryKeys.agentPerfAll() });
      qc.removeQueries({ queryKey: queryKeys.agent(id) });
      // Removed, not invalidated: reloading a deleted agent's stats would answer 404.
      qc.removeQueries({ queryKey: queryKeys.agentStatsOf(id) });
    },
  });
}

/** Dynamic model list for a provider (editor model picker). */
export function useProviderModels(provider: Provider | null | undefined) {
  return useQuery({
    queryKey: queryKeys.providerModels(provider),
    queryFn: () => api.get<ModelInfo[]>(`/providers/${provider}/models`),
    enabled: !!provider,
    staleTime: 5 * 60_000,
  });
}
