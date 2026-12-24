import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAgentPerformance, useAgentRunHistory, useAgentStats } from "./agents";
import { useCiRefresh } from "./ci";
import { useSkillStats } from "./skills";

let sent: string[];
let nextCursor: string | null;

beforeEach(() => {
  sent = [];
  nextCursor = null;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    sent.push(`${init?.method ?? "GET"} ${u.pathname}${u.search}`);
    return new Response(JSON.stringify({ items: [], next_cursor: u.searchParams.has("cursor") ? null : nextCursor }));
  });
});
afterEach(() => vi.unstubAllGlobals());

const wrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
};

const count = (request: string) => sent.filter((r) => r === request).length;

describe("stats hooks", () => {
  it("AC-22: refresh then stats refetched", async () => {
    const { result } = renderHook(
      () => ({ stats: useAgentStats("a1", "30"), perf: useAgentPerformance("30"), refresh: useCiRefresh() }),
      { wrapper: wrapper() },
    );
    // both queries hold data before the refresh, so a second GET can only be a reload
    await waitFor(() => expect(result.current.stats.isSuccess && result.current.perf.isSuccess).toBe(true));

    await act(() => result.current.refresh.mutateAsync());

    // AC-22: the existing refresh is used, sent once
    expect(count("POST /ci/refresh")).toBe(1);
    // AC-22: imported runs change the agent's numbers, so they are loaded again after the refresh
    await waitFor(() => expect(count("GET /agents/a1/stats?period=30")).toBe(2));
    // AC-22: and the page's numbers too
    await waitFor(() => expect(count("GET /agents/performance?period=30")).toBe(2));
  });

  it("AC-1: every stats request carries the period", async () => {
    renderHook(
      () => ({ stats: useAgentStats("a1", "7"), perf: useAgentPerformance("7"), skill: useSkillStats("s1", "7") }),
      { wrapper: wrapper() },
    );

    // AC-1: the server answers for the picked period only when it is in the request
    await waitFor(() =>
      expect([...sent].sort()).toEqual([
        "GET /agents/a1/stats?period=7",
        "GET /agents/performance?period=7",
        "GET /skills/s1/stats?period=7",
      ]),
    );
  });

  it("AC-18: the next history page is asked for with the cursor of the previous one", async () => {
    nextCursor = "run-20";
    const { result } = renderHook(() => useAgentRunHistory("a1", "1"), { wrapper: wrapper() });
    // AC-18: a cursor from the server means there is more to show
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));

    await act(() => result.current.fetchNextPage());

    // AC-18: page two continues after the last run of page one, in the same period
    expect(sent).toEqual([
      "GET /agents/a1/stats/runs?period=1",
      "GET /agents/a1/stats/runs?period=1&cursor=run-20",
    ]);
    // AC-18: a null cursor means there is nothing more to show
    await waitFor(() => expect(result.current.hasNextPage).toBe(false));
  });
});

describe("stats hooks while the period changes", () => {
  it.each([
    ["agent", useAgentStats],
    ["skill", useSkillStats],
  ])("R5-1: %s stats keep the previous period, never another one's numbers", async (_name, useStats) => {
    const { result, rerender } = renderHook(
      ({ id, period }: { id: string; period: "7" | "30" }) => useStats(id, period),
      { wrapper: wrapper(), initialProps: { id: "x1", period: "30" } },
    );
    // the first period is loaded, so there are numbers that could stay on screen
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const shown = result.current.data;

    rerender({ id: "x1", period: "7" });
    // R5-1: the same entity keeps its numbers until the new period answers
    expect(result.current.data).toBe(shown);
    // R5-1: then the answer of the new period takes their place
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

    rerender({ id: "x2", period: "7" });
    // R5-1: numbers of one agent or skill never stand in for another
    expect(result.current.data).toBeUndefined();
  });
});
