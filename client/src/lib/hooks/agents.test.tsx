import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAgentRunHistory, useAgentStats, useDeleteAgent, useUpdateAgent } from "./agents";

let sent: string[];

beforeEach(() => {
  sent = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    sent.push(`${init?.method ?? "GET"} ${u.pathname}${u.search}`);
    return new Response(JSON.stringify({ id: "a1", items: [], next_cursor: null }));
  });
});
afterEach(() => vi.unstubAllGlobals());

/* The stats screens and the mutation are separate components in the app, so they get separate
   hook trees here, sharing one cache. */
const setup = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
};

const count = (request: string) => sent.filter((r) => r === request).length;
const cached = (qc: QueryClient, agentId: string) =>
  qc
    .getQueryCache()
    .findAll({ queryKey: ["agent-stats", agentId] })
    .map((q) => q.queryKey.slice(2).join("/"))
    .sort();

const useStatsScreens = () => [
  useAgentStats("a1", "7"),
  useAgentStats("a1", "30"),
  useAgentRunHistory("a1", "7"),
  useAgentStats("a2", "30"),
];

describe("agent mutations and cached stats", () => {
  it("R1-1: an updated agent's cached stats are loaded again", async () => {
    const { wrapper } = setup();
    const stats = renderHook(useStatsScreens, { wrapper });
    // every query holds data before the update, so a second GET can only be a reload
    await waitFor(() => expect(stats.result.current.every((q) => q.isSuccess)).toBe(true));
    const { result } = renderHook(() => useUpdateAgent(), { wrapper });

    await act(() => result.current.mutateAsync({ id: "a1", patch: { name: "Renamed" } }));

    // R1-1: the stats carry the agent's name, so every period is stale after an update
    await waitFor(() => expect(count("GET /agents/a1/stats?period=7")).toBe(2));
    // R1-1: the other period too
    await waitFor(() => expect(count("GET /agents/a1/stats?period=30")).toBe(2));
    // R1-1: the run history sits under the same entry
    await waitFor(() => expect(count("GET /agents/a1/stats/runs?period=7")).toBe(2));
  });

  it("R1-1: a deleted agent's stats leave the cache and are not requested again", async () => {
    const { qc, wrapper } = setup();
    const stats = renderHook(useStatsScreens, { wrapper });
    // the entries exist before the delete, so their absence afterwards is the delete's doing
    await waitFor(() => expect(stats.result.current.every((q) => q.isSuccess)).toBe(true));
    const { result } = renderHook(() => useDeleteAgent(), { wrapper });

    await act(() => result.current.mutateAsync("a1"));

    // R1-1: stats and history of every period are dropped with the agent
    expect(cached(qc, "a1")).toEqual([]);
    // R1-1: another agent's numbers stay
    expect(cached(qc, "a2")).toEqual(["30"]);
    // R1-1: a reload of a deleted agent would only answer 404, so only the first GET was sent
    expect(sent.filter((r) => r.startsWith("GET /agents/a1/stats")).length).toBe(3);
  });
});
