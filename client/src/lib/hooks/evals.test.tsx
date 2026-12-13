import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EvalRunSummary } from "@devdigest/shared";

const get = vi.fn();
const post = vi.fn();
vi.mock("../api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { useEvalRuns, useStartEvalRun, usePromoteEvalRun, EVAL_POLL_MS } from "./evals";
import { queryKeys } from "./keys";

const run = (status: EvalRunSummary["status"]) => ({ id: "e1", status }) as unknown as EvalRunSummary;

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

describe("eval hooks", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset();
    post.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("AC-17: polls the run list every 2 s while a run is running, stops once it is done, then refreshes cases", async () => {
    get.mockResolvedValue([run("running")]);
    const { qc, wrapper } = setup();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    renderHook(() => useEvalRuns("a1"), { wrapper });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(get).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    expect(get).toHaveBeenCalledTimes(2);

    get.mockResolvedValue([run("done")]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    const callsWhenDone = get.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS * 3);
    });
    expect(get).toHaveBeenCalledTimes(callsWhenDone);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.evalCasesAll() });
  });

  it("AC-19: a rejected start (409) surfaces the server text and still refreshes the run list", async () => {
    post.mockRejectedValue(new Error("Run already in progress"));
    const { qc, wrapper } = setup();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const hook = renderHook(() => useStartEvalRun("a1"), { wrapper });
    await act(async () => {
      hook.result.current.mutate({ trials: 1 });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(hook.result.current.error?.message).toBe("Run already in progress");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.evalRunsAll() });
  });

  it("AC-38: a successful promote refreshes the agent detail, its skill links, dashboards and compare", async () => {
    post.mockResolvedValue({ version: 4 });
    const { qc, wrapper } = setup();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const hook = renderHook(() => usePromoteEvalRun(), { wrapper });
    await act(async () => {
      hook.result.current.mutate("e1");
      await vi.advanceTimersByTimeAsync(0);
    });
    for (const queryKey of [
      queryKeys.agents(),
      queryKeys.agentAll(),
      queryKeys.agentSkillsAll(),
      queryKeys.evalDashboardAll(),
      queryKeys.evalCompareAll(),
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    }
  });
});
