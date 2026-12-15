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

import { useEvalRuns, usePromoteEvalRun, EVAL_POLL_MS } from "./evals";
import { queryKeys } from "./keys";

const run = (status: EvalRunSummary["status"]) => ({ id: "e1", status }) as unknown as EvalRunSummary;

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

/** Whether a cached query is marked stale for refetch (what the user then sees refreshed). */
const isInvalidated = (qc: QueryClient, queryKey: readonly unknown[]) => qc.getQueryState(queryKey)?.isInvalidated === true;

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
    qc.setQueryData(queryKeys.evalCases("a1"), []);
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
    // No more polling once the run is done.
    expect(get).toHaveBeenCalledTimes(callsWhenDone);
    // The cached case list is marked stale, so the case states show the new results.
    expect(isInvalidated(qc, queryKeys.evalCases("a1"))).toBe(true);
  });

  it("AC-38: a successful promote refreshes the agent detail, its skill links, dashboards and compare", async () => {
    post.mockResolvedValue({ version: 4 });
    const { qc, wrapper } = setup();
    const cached = [
      [...queryKeys.agents()],
      [...queryKeys.agentAll(), "a1"],
      [...queryKeys.agentSkillsAll(), "a1"],
      [...queryKeys.evalDashboardAll(), "a1"],
      [...queryKeys.evalCompareAll(), "e0", "e1"],
    ];
    for (const key of cached) qc.setQueryData(key, {});
    const hook = renderHook(() => usePromoteEvalRun(), { wrapper });
    await act(async () => {
      hook.result.current.mutate("e1");
      await vi.advanceTimersByTimeAsync(0);
    });
    // Every cached view that shows the agent's config is marked stale and reloads with the new version.
    expect(cached.filter((key) => !isInvalidated(qc, key))).toEqual([]);
  });
});
