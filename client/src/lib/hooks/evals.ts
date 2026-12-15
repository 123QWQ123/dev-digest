/* hooks/evals.ts — React Query hooks for the eval pipeline (SPEC-06): cases, runs, dashboards, Compare.
   Runs execute in the background on the server, so every read that can show a `running` run polls
   every EVAL_POLL_MS until none is running (AC-17). */
"use client";

import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  EvalAgentDashboard,
  EvalCaseFromFindingBody,
  EvalCasePatch,
  EvalCasePreview,
  EvalCaseRecord,
  EvalCompare,
  EvalOverview,
  EvalPromoteResponse,
  EvalRunAllResponse,
  EvalRunDetail,
  EvalRunStartBody,
  EvalRunSummary,
  EvalSkillDashboard,
  EvalSkillRunStartBody,
} from "@devdigest/shared";
import { api } from "../api";
import { queryKeys } from "./keys";

/** How often run status is re-read while a run is `running`. */
export const EVAL_POLL_MS = 2_000;

const isRunning = (r: { status: string } | null | undefined) => r?.status === "running";
const poll = (running: boolean) => (running ? EVAL_POLL_MS : false);

/** Input of the Case Editor (`POST /agents/:id/eval-cases`); the server validates it (400 + `details.fields`). */
export interface CreateEvalCaseInput {
  name: string;
  diff: string;
  kind: "must_find" | "must_not_flag";
  file: string;
  start_line: number;
  end_line: number;
  notes?: string | null;
}

/** Re-reads cases once the last running single-case check has settled (its result is new). */
function useInvalidateOnChecksSettled(running: boolean) {
  const qc = useQueryClient();
  const was = React.useRef(false);
  React.useEffect(() => {
    // Syncs the cache with the server: a finished check changes the case's last result.
    if (was.current && !running) {
      void qc.invalidateQueries({ queryKey: queryKeys.evalCasesAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.evalCaseAll() });
    }
    was.current = running;
  }, [running, qc]);
}

/** Cases of one agent; polls while any of them has a single-case check running (S6/AC-50). */
export function useEvalCases(agentId: string | null | undefined) {
  const query = useQuery({
    queryKey: queryKeys.evalCases(agentId),
    queryFn: () => api.get<EvalCaseRecord[]>(`/agents/${agentId}/eval-cases`),
    enabled: !!agentId,
    refetchInterval: (q) => poll(!!q.state.data?.some((c) => c.check_running)),
  });
  useInvalidateOnChecksSettled(!!query.data?.some((c) => c.check_running));
  return query;
}

/** One saved case with its last result; polls while its single-case check runs (S6/AC-50, AC-51). */
export function useEvalCase(caseId: string | null | undefined) {
  const query = useQuery({
    queryKey: queryKeys.evalCase(caseId),
    queryFn: () => api.get<EvalCaseRecord>(`/eval-cases/${caseId}`),
    enabled: !!caseId,
    refetchInterval: (q) => poll(!!q.state.data?.check_running),
  });
  useInvalidateOnChecksSettled(!!query.data?.check_running);
  return query;
}

/** Run history of one agent, newest first. Cases and dashboards are refreshed when the last running run settles. */
export function useEvalRuns(agentId: string | null | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.evalRuns(agentId),
    queryFn: () => api.get<EvalRunSummary[]>(`/agents/${agentId}/eval-runs`),
    enabled: !!agentId,
    refetchInterval: (q) => poll(!!q.state.data?.some(isRunning)),
  });
  const running = !!query.data?.some(isRunning);
  const wasRunning = React.useRef(false);
  React.useEffect(() => {
    // Syncs the cache with the server: a finished run changes every case's last result and the metrics.
    if (wasRunning.current && !running) {
      void qc.invalidateQueries({ queryKey: queryKeys.evalCasesAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.evalDashboardAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.evalOverview() });
    }
    wasRunning.current = running;
  }, [running, qc]);
  return query;
}

export function useEvalRun(runId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.evalRun(runId),
    queryFn: () => api.get<EvalRunDetail>(`/eval-runs/${runId}`),
    enabled: !!runId,
    refetchInterval: (q) => poll(isRunning(q.state.data)),
  });
}

export function useEvalDashboard(agentId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.evalDashboard(agentId),
    queryFn: () => api.get<EvalAgentDashboard>(`/agents/${agentId}/eval-dashboard`),
    enabled: !!agentId,
    refetchInterval: (q) => poll(isRunning(q.state.data?.latest) || !!q.state.data?.runs.some(isRunning)),
  });
}

export function useEvalOverview() {
  return useQuery({
    queryKey: queryKeys.evalOverview(),
    queryFn: () => api.get<EvalOverview>("/evals/overview"),
    refetchInterval: (q) => poll(!!q.state.data?.recent_runs.some(isRunning)),
  });
}

/** Compare run `a` (older) with `b` (newer). */
export function useEvalCompare(a: string | null | undefined, b: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.evalCompare(a, b),
    queryFn: () => api.get<EvalCompare>(`/eval-runs/compare?a=${encodeURIComponent(a!)}&b=${encodeURIComponent(b!)}`),
    enabled: !!a && !!b,
  });
}

/** The case a finding would become — read-only, nothing is saved (AC-4). Enabled only while the dialog is open. */
export function useEvalCasePreview(findingId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.evalCasePreview(findingId),
    queryFn: () => api.get<EvalCasePreview>(`/findings/${findingId}/eval-case/preview`),
    enabled: !!findingId,
    retry: false,
    gcTime: 0,
  });
}

function useInvalidateCases() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: queryKeys.evalCasesAll() });
    void qc.invalidateQueries({ queryKey: queryKeys.evalCaseAll() });
    void qc.invalidateQueries({ queryKey: queryKeys.evalDashboardAll() });
    void qc.invalidateQueries({ queryKey: queryKeys.evalOverview() });
  };
}

/** `owner` is the choice of the "Turn into eval case" dialog (S7/AC-6); omitted → the finding's agent. */
export function useCreateEvalCaseFromFinding(findingId: string) {
  const invalidate = useInvalidateCases();
  return useMutation({
    mutationFn: (owner?: EvalCaseFromFindingBody) =>
      owner ? api.post<EvalCaseRecord>(`/findings/${findingId}/eval-case`, owner) : api.post<EvalCaseRecord>(`/findings/${findingId}/eval-case`),
    onSuccess: invalidate,
  });
}

export function useCreateEvalCase(agentId: string) {
  const invalidate = useInvalidateCases();
  return useMutation({
    mutationFn: (input: CreateEvalCaseInput) => api.post<EvalCaseRecord>(`/agents/${agentId}/eval-cases`, input),
    onSuccess: invalidate,
  });
}

/** Start a single-case check (`POST /eval-cases/:id/check`). Not an eval run (S6 D9): only the case's last result changes.
    A 409 means a check is already running, so the reads are refreshed on error too. */
export function useRunEvalCase() {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.evalCasesAll() });
    void qc.invalidateQueries({ queryKey: queryKeys.evalCaseAll() });
  };
  return useMutation({
    // POST only answers 202; serialising them keeps repeated clicks ordered.
    scope: { id: "eval-check" },
    mutationFn: ({ caseId, hostAgentId }: { caseId: string; hostAgentId?: string }) =>
      api.post<{ id: string }>(`/eval-cases/${caseId}/check`, hostAgentId ? { host_agent_id: hostAgentId } : {}),
    onSuccess: refresh,
    onError: refresh,
  });
}

export function useUpdateEvalCase() {
  const invalidate = useInvalidateCases();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: EvalCasePatch }) =>
      api.patch<EvalCaseRecord>(`/eval-cases/${id}`, patch),
    onSuccess: invalidate,
  });
}

export function useDeleteEvalCase() {
  const invalidate = useInvalidateCases();
  return useMutation({
    mutationFn: (id: string) => api.del<void>(`/eval-cases/${id}`),
    onSuccess: invalidate,
  });
}

function useInvalidateRuns() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: queryKeys.evalRunsAll() });
    void qc.invalidateQueries({ queryKey: queryKeys.evalDashboardAll() });
    void qc.invalidateQueries({ queryKey: queryKeys.evalOverview() });
  };
}

/** Start a run. Serialized per agent so a double click can't race the server's one-run-per-agent rule (AC-19). */
export function useStartEvalRun(agentId: string) {
  const invalidate = useInvalidateRuns();
  return useMutation({
    scope: { id: `eval-run:${agentId}` },
    mutationFn: (body: EvalRunStartBody) => api.post<{ id: string }>(`/agents/${agentId}/eval-runs`, body),
    onSuccess: invalidate,
    // A 409 means a run is already going: the list must show it.
    onError: invalidate,
  });
}

export function useRunAllEvals() {
  const invalidate = useInvalidateRuns();
  return useMutation({
    mutationFn: () => api.post<EvalRunAllResponse>("/evals/run-all"),
    onSuccess: invalidate,
  });
}

export function usePromoteEvalRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) => api.post<EvalPromoteResponse>(`/eval-runs/${runId}/promote`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.agents() });
      // Promote writes a new agent version (prompt, model, skills): refresh the editor's detail and skill links too.
      void qc.invalidateQueries({ queryKey: queryKeys.agentAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.agentSkillsAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.evalDashboardAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.evalCompareAll() });
    },
  });
}

/** Cases owned by one skill; polls while any of them has a single-case check running (S7/AC-17). */
export function useSkillEvalCases(skillId: string | null | undefined) {
  const query = useQuery({
    queryKey: queryKeys.skillEvalCases(skillId),
    queryFn: () => api.get<EvalCaseRecord[]>(`/skills/${skillId}/eval-cases`),
    enabled: !!skillId,
    refetchInterval: (q) => poll(!!q.state.data?.some((c) => c.check_running)),
  });
  useInvalidateOnChecksSettled(!!query.data?.some((c) => c.check_running));
  return query;
}

/** Case Editor for a skill (`POST /skills/:id/eval-cases`, S7/AC-3). */
export function useCreateSkillEvalCase(skillId: string) {
  const invalidate = useInvalidateCases();
  return useMutation({
    mutationFn: (input: CreateEvalCaseInput) => api.post<EvalCaseRecord>(`/skills/${skillId}/eval-cases`, input),
    onSuccess: invalidate,
  });
}

/** Latest run, deltas, history, hosts of one skill. While a skill run is `running` it polls; when the run settles
    the cases and the overview are refreshed (S7/AC-16). */
export function useSkillEvalDashboard(skillId: string | null | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.skillEvalDashboard(skillId),
    queryFn: () => api.get<EvalSkillDashboard>(`/skills/${skillId}/eval-dashboard`),
    enabled: !!skillId,
    refetchInterval: (q) => poll(!!q.state.data?.runs.some(isRunning)),
  });
  const running = !!query.data?.runs.some(isRunning);
  const wasRunning = React.useRef(false);
  React.useEffect(() => {
    // Syncs the cache with the server: a finished run changes every case's last result and the overview.
    if (wasRunning.current && !running) {
      void qc.invalidateQueries({ queryKey: queryKeys.evalCasesAll() });
      void qc.invalidateQueries({ queryKey: queryKeys.evalOverview() });
    }
    wasRunning.current = running;
  }, [running, qc]);
  return query;
}

/** Start a skill run in a host agent. Serialized per skill (one running run per skill, S7/AC-11). */
export function useStartSkillEvalRun(skillId: string) {
  const invalidate = useInvalidateRuns();
  return useMutation({
    scope: { id: `eval-run:skill:${skillId}` },
    mutationFn: (body: EvalSkillRunStartBody) => api.post<{ id: string }>(`/skills/${skillId}/eval-runs`, body),
    onSuccess: invalidate,
    // A 409 means a run is already going: the dashboard must show it.
    onError: invalidate,
  });
}
