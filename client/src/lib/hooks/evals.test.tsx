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

import { useSkillEvalCases, useSkillEvalDashboard, useEvalCase, useEvalCases, useEvalDashboard, useEvalRuns, usePromoteEvalRun, EVAL_POLL_MS } from "./evals";
import { useAgent } from "./agents";

const run = (status: EvalRunSummary["status"]) => ({ id: "e1", status }) as unknown as EvalRunSummary;

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

/** Answers GET by URL; `responses[url]` is read on every call, so a test can change it between fetches. */
function serve(responses: Record<string, unknown>) {
  get.mockImplementation(async (url: string) => {
    if (!(url in responses)) throw new Error(`unexpected GET ${url}`);
    return responses[url];
  });
}

const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });

describe("eval hooks", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset();
    post.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("AC-17: polls the run list every 2 s while a run is running, stops once it is done, then shows the new case results", async () => {
    const responses: Record<string, unknown> = {
      "/agents/a1/eval-runs": [run("running")],
      "/agents/a1/eval-cases": [{ id: "c1", last_result: null }],
    };
    serve(responses);
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ runs: useEvalRuns("a1"), cases: useEvalCases("a1") }), { wrapper });
    await flush();
    const runLoads = () => get.mock.calls.filter(([url]) => url === "/agents/a1/eval-runs").length;
    // One load on mount, one more per poll interval while the run is running.
    expect(runLoads()).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    expect(runLoads()).toBe(2);

    responses["/agents/a1/eval-runs"] = [run("done")];
    responses["/agents/a1/eval-cases"] = [{ id: "c1", last_result: { pass: true } }];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    const loadsWhenDone = runLoads();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS * 3);
    });
    // No more polling once the run is done.
    expect(runLoads()).toBe(loadsWhenDone);
    // The case list the screen shows now carries the finished run's result.
    expect(result.current.cases.data).toEqual([{ id: "c1", last_result: { pass: true } }]);
  });

  it("AC-38: after a promote the agent detail and the eval dashboard show the new version", async () => {
    const responses: Record<string, unknown> = {
      "/agents/a1": { id: "a1", version: 3 },
      "/agents/a1/eval-dashboard": { agent_version: 3, latest: null, runs: [] },
    };
    serve(responses);
    post.mockResolvedValue({ version: 4 });
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({ agent: useAgent("a1"), dashboard: useEvalDashboard("a1"), promote: usePromoteEvalRun() }),
      { wrapper },
    );
    await flush();
    expect(result.current.agent.data).toEqual({ id: "a1", version: 3 });

    responses["/agents/a1"] = { id: "a1", version: 4 };
    responses["/agents/a1/eval-dashboard"] = { agent_version: 4, latest: null, runs: [] };
    await act(async () => {
      result.current.promote.mutate("e1");
      await vi.advanceTimersByTimeAsync(0);
    });
    await flush();
    // The promote request names the newer run.
    expect(post).toHaveBeenCalledWith("/eval-runs/e1/promote");
    // Both views reload and show the promoted version without a page reload.
    expect(result.current.agent.data).toEqual({ id: "a1", version: 4 });
    expect(result.current.dashboard.data).toEqual({ agent_version: 4, latest: null, runs: [] });
  });

  it("S6/AC-50: useEvalCase polls every 2 s while check_running and stops once the check ended", async () => {
    const responses: Record<string, unknown> = { "/eval-cases/c1": { id: "c1", check_running: true, last_result: null } };
    serve(responses);
    const { wrapper } = setup();
    const { result } = renderHook(() => useEvalCase("c1"), { wrapper });
    await flush();
    const loads = () => get.mock.calls.filter(([url]) => url === "/eval-cases/c1").length;
    // Expected: one load on mount, one more per interval while running.
    expect(loads()).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    expect(loads()).toBe(2);

    responses["/eval-cases/c1"] = { id: "c1", check_running: false, last_result: { pass: true } };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    // One more read follows the settle itself (cache refresh), then polling stops.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    const settled = loads();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS * 3);
    });
    // Expected: no polling after the check ended, and the result is available.
    expect(loads()).toBe(settled);
    expect(result.current.data?.last_result).toEqual({ pass: true });
  });
  it("S7/AC-16: the skill dashboard polls every 2 s while a skill run is running, then refreshes the cases", async () => {
    const responses: Record<string, unknown> = {
      "/skills/s1/eval-dashboard": { runs: [run("running")], latest: null },
      "/skills/s1/eval-cases": [{ id: "c1", last_result: null }],
    };
    serve(responses);
    const { wrapper } = setup();
    renderHook(() => ({ d: useSkillEvalDashboard("s1"), c: useSkillEvalCases("s1") }), { wrapper });
    await flush();
    const loads = (u: string) => get.mock.calls.filter(([url]) => url === u).length;
    // Expected: one load on mount, one more per interval while running.
    expect(loads("/skills/s1/eval-dashboard")).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS);
    });
    expect(loads("/skills/s1/eval-dashboard")).toBe(2);
    const casesBefore = loads("/skills/s1/eval-cases");

    responses["/skills/s1/eval-dashboard"] = { runs: [run("done")], latest: null };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS * 2);
    });
    // Expected: the settle re-reads the cases (new last results) and polling then stops.
    expect(loads("/skills/s1/eval-cases")).toBeGreaterThan(casesBefore);
    const settled = loads("/skills/s1/eval-dashboard");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVAL_POLL_MS * 3);
    });
    expect(loads("/skills/s1/eval-dashboard")).toBe(settled);
  });
});
