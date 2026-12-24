import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AgentPerf, AgentPerfRow } from "@devdigest/shared";
import messages from "../../../../../messages/en/agentPerformance.json";
import statsMessages from "../../../../../messages/en/stats.json";

const NOW = "2026-12-24T12:00:00Z";

const nav = vi.hoisted(() => {
  let params = new URLSearchParams();
  const listeners = new Set<() => void>();
  return {
    repoId: "r1" as string | null,
    get: () => params,
    set: (search: string) => {
      params = new URLSearchParams(search);
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
});

vi.mock("next/navigation", async () => {
  const react = await import("react");
  return {
    usePathname: () => "/agent-performance",
    useRouter: () => ({ replace: (href: string) => nav.set(href.split("?")[1] ?? "") }),
    useSearchParams: () => react.useSyncExternalStore(nav.subscribe, nav.get, nav.get),
  };
});
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/lib/repo-context", () => ({ useActiveRepo: () => ({ repoId: nav.repoId }) }));
// Recharts needs layout APIs jsdom lacks — the legend is what we assert on.
vi.mock("@devdigest/ui", async (orig) => ({
  ...(await orig<typeof import("@devdigest/ui")>()),
  Donut: ({
    segments,
    formatValue,
  }: {
    segments: { label: string; value: number }[];
    formatValue: (v: number) => string;
  }) => (
    <ul data-testid="ring">
      {segments.map((s) => (
        <li key={s.label}>{`${s.label} ${formatValue(s.value)}`}</li>
      ))}
    </ul>
  ),
}));

import { AgentPerformanceView } from "./AgentPerformanceView";

const row = (over: Partial<AgentPerfRow>): AgentPerfRow => ({
  agent_id: "a1",
  agent_name: "Security Reviewer",
  provider: "openrouter",
  model: "m1",
  runs: 6,
  findings_total: 5,
  accepted: 4,
  dismissed: 1,
  accept_rate: 0.8,
  dismiss_rate: 0.2,
  avg_findings_per_run: 1,
  total_cost_usd: 1.2,
  avg_cost_usd: 0.2,
  avg_latency_ms: 12_400,
  last_run_at: "2026-12-24T09:00:00Z",
  findings_by_severity: { CRITICAL: 1, WARNING: 2, SUGGESTION: 2 },
  trend: [],
  runs_without_cost: 0,
  ...over,
});

const perf = (over: Partial<AgentPerf["summary"]> = {}, rest: Partial<AgentPerf> = {}): AgentPerf => ({
  summary: {
    runs: 9,
    total_cost_usd: 1.5,
    avg_accept_rate: 0.8,
    most_active_agent: "Security Reviewer",
    accepted: 4,
    dismissed: 1,
    runs_without_cost: 2,
    cost_delta_usd: 0.21,
    most_active_runs: 6,
    runs_over_time: [
      { from: "2026-12-10T12:00:00Z", to: "2026-12-17T12:00:00Z", runs: 0 },
      { from: "2026-12-17T12:00:00Z", to: NOW, runs: 9 },
    ],
    ...over,
  },
  agents: [
    row({}),
    row({
      agent_id: "a2",
      agent_name: "Architecture Reviewer",
      runs: 2,
      accepted: 0,
      dismissed: 1,
      accept_rate: 0,
      avg_cost_usd: null,
      last_run_at: null,
    }),
  ],
  cost_by_agent: [
    { key: "a1", label: "Security Reviewer", value: 1.2 },
    { key: null, label: "", value: 0.3 },
  ],
  cost_by_model: [
    { key: "m1", label: "m1", value: 1.2 },
    { key: null, label: "", value: 0.3 },
  ],
  period_days: 30,
  deleted_agents: {
    runs: 1,
    accepted: 0,
    dismissed: 0,
    accept_rate: null,
    total_cost_usd: 0.3,
    avg_cost_usd: 0.3,
    runs_without_cost: 0,
    avg_latency_ms: null,
    last_run_at: "2026-12-23T12:00:00Z",
  },
  ...rest,
});

type Answer = () => Response | Promise<Response>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let answers: Record<string, Answer>;
let sent: string[];
let queryClient: QueryClient;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  nav.set("");
  nav.repoId = "r1";
  sent = [];
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  answers = { "30": () => json(perf()) };
  vi.stubGlobal("fetch", async (url: string) => {
    const u = new URL(url);
    sent.push(`${u.pathname}${u.search}`);
    if (u.pathname === "/ci/refresh") return answers.sync!();
    return answers[u.searchParams.get("period")!]!();
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderPage = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={{ agentPerformance: messages, stats: statsMessages }}>
        <AgentPerformanceView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

const card = (name: string) => screen.getByRole("group", { name });
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const loaded = () => screen.findByRole("table");

describe("AgentPerformanceView", () => {
  it("AC-1/AC-2: picking 7 days requests period=7 and shows its numbers", async () => {
    nav.set("period=abc");
    answers["7"] = () => json(perf({ runs: 3 }));
    const user = userEvent.setup();
    renderPage();
    await loaded();

    // AC-2: an unknown period in the URL is read as 30 days
    expect(sent).toEqual(["/agents/performance?period=30"]);
    // the 30-day total
    expect(card("Total runs")).toHaveTextContent("9");

    await user.click(screen.getByRole("button", { name: "7 days" }));

    // AC-1: the numbers are those of the picked period
    await waitFor(() => expect(card("Total runs")).toHaveTextContent("3"));
    // AC-1: asked from the API with that period
    expect(sent).toContain("/agents/performance?period=7");
  });

  it("AC-8/AC-5: shows total runs, total cost, pooled accept rate and the most active agent", async () => {
    renderPage();
    await loaded();

    // AC-8: total runs of the workspace
    expect(card("Total runs")).toHaveTextContent("9");
    // AC-8: total known cost
    expect(within(card("Total cost")).getByText("$1.50")).toBeInTheDocument();
    // AC-5: runs with unknown cost are counted next to the total
    expect(within(card("Total cost")).getByText("2 runs without cost")).toBeInTheDocument();
    // AC-8: accept rate over all findings (5 decided, so no small-sample label)
    expect(card("Accept rate")).toHaveTextContent("80%");
    // AC-8: the agent with the most runs and its count
    expect(card("Most active")).toHaveTextContent("Security Reviewer6 runs");
  });

  it.each([
    [0.21, "+$0.21 vs previous 30 days"],
    [-0.05, "−$0.05 vs previous 30 days"],
  ])("AC-9: difference %s reads %s", async (delta, text) => {
    answers["30"] = () => json(perf({ cost_delta_usd: delta }));
    renderPage();
    await loaded();

    // AC-9: the difference to the previous period is signed and says what it compares with
    expect(card("Total cost")).toHaveTextContent(text);
  });

  it("AC-9: no difference without a comparable previous period", async () => {
    answers["30"] = () => json(perf({ cost_delta_usd: null }));
    renderPage();
    await loaded();

    // AC-9: nothing to compare with, so nothing is claimed
    expect(card("Total cost")).not.toHaveTextContent("vs previous");
  });

  it("AC-10/AC-11/AC-14/AC-6/AC-5: lists the agents with their columns in the server's order, deleted agents last", async () => {
    renderPage();
    await loaded();

    // AC-10: the columns of the table
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Agent",
      "Runs",
      "Avg cost",
      "Avg duration",
      "Accept rate",
      "Last run",
      "Details",
    ]);
    const [first, second, last] = bodyRows();
    // AC-11: the server's order is kept (not re-sorted by name)
    expect(bodyRows().map((r) => within(r).getByRole("rowheader").textContent)).toEqual([
      "Security Reviewer",
      "Architecture Reviewer",
      "Deleted agents",
    ]);
    // AC-10: runs, average cost, average duration, accept rate and last run of an agent
    expect(within(first!).getAllByRole("cell").map((c) => c.textContent)).toEqual([
      "6",
      "$0.200",
      "12.4 s",
      "80%",
      "3 hours ago",
      "View",
    ]);
    // the absolute time of the last run stays reachable
    expect(within(first!).getByText("3 hours ago")).toHaveAttribute(
      "title",
      new Date("2026-12-24T09:00:00Z").toLocaleString(),
    );
    // AC-6: one decided finding is a small sample, shown with its fraction
    expect(second).toHaveTextContent("0% (0/1) small sample");
    // AC-5: an unknown cost is a dash, never $0.00
    expect(within(second!).getAllByRole("cell")[1]).toHaveTextContent("—");
    // AC-14: the sum of deleted agents has nothing to open
    expect(within(last!).queryByRole("link")).not.toBeInTheDocument();
  });

  it("AC-12: name and View link to ?tab=stats&period=7", async () => {
    nav.set("period=7");
    answers["7"] = () => json(perf());
    renderPage();
    await loaded();

    // AC-12: the name opens the agent's Stats tab with the same period
    expect(screen.getByRole("link", { name: "Architecture Reviewer" })).toHaveAttribute(
      "href",
      "/agents/a2?tab=stats&period=7",
    );
    // AC-12: so does View
    expect(screen.getByRole("link", { name: "View Architecture Reviewer" })).toHaveAttribute(
      "href",
      "/agents/a2?tab=stats&period=7",
    );
    // a name cut with an ellipsis stays readable in the tooltip
    expect(screen.getByRole("link", { name: "Architecture Reviewer" })).toHaveAttribute(
      "title",
      "Architecture Reviewer",
    );
  });

  it("AC-13: splits the cost by agent and by model, high to low, naming the parts without a key", async () => {
    renderPage();
    await loaded();
    const items = (name: string) => within(card(name)).getAllByRole("listitem").map((i) => i.textContent);

    // AC-13: by agent, the server's high-to-low order; the deleted part is named
    expect(items("Cost by agent")).toEqual(["Security Reviewer $1.20", "Deleted agents $0.300"]);
    // AC-13: by model; a run without a model is named too
    expect(items("Cost by model")).toEqual(["m1 $1.20", "Unknown model $0.300"]);
  });

  it("AC-13: all known costs 0 give names with $0.00 and no ring; no known cost gives a text", async () => {
    answers["30"] = () => json(perf({}, { cost_by_agent: [{ key: "a1", label: "Free", value: 0 }], cost_by_model: [] }));
    renderPage();
    await loaded();

    // a free model is a known cost of $0.00
    expect(within(card("Cost by agent")).getByRole("listitem")).toHaveTextContent("Free$0.00");
    // a ring of zeros would draw nothing
    expect(screen.queryByTestId("ring")).not.toBeInTheDocument();
    // without any known cost there is nothing to split
    expect(card("Cost by model")).toHaveTextContent("No known cost in this period");
  });

  it("AC-27: line with the same numbers as text; no line for one run", async () => {
    renderPage();
    await loaded();
    const date = (iso: string) => new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" });

    // AC-27: every interval of the line is also readable as text, zeros included
    expect(
      within(screen.getByRole("list", { name: "Runs over time" }))
        .getAllByRole("listitem")
        .map((i) => i.textContent),
    ).toEqual([
      `${date("2026-12-10T12:00:00Z")} – ${date("2026-12-17T12:00:00Z")}: 0 runs`,
      `${date("2026-12-17T12:00:00Z")} – ${date(NOW)}: 9 runs`,
    ]);
  });

  it("AC-27: one run in the period has no line", async () => {
    answers["30"] = () => json(perf({ runs: 1 }));
    renderPage();
    await loaded();

    // one point is not a trend
    expect(screen.queryByRole("list", { name: "Runs over time" })).not.toBeInTheDocument();
  });

  it("AC-22: Sync CI is offered and disabled while pending; AC-23: numbers stay", async () => {
    let answer!: (r: Response) => void;
    answers.sync = () => new Promise<Response>((resolve) => (answer = resolve));
    const user = userEvent.setup();
    renderPage();
    await loaded();

    await user.click(screen.getByRole("button", { name: "Sync CI" }));
    // AC-22: a running sync cannot be started twice
    expect(screen.getByRole("button", { name: "Sync CI" })).toBeDisabled();

    answers["30"] = () => json({}, 500);
    answer(json({ ingested: 0, skipped: 0, unreachable: ["acme/api"] }));

    // AC-23: the failure is announced
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not sync CI runs. Try again.");
    // the stats were asked for again, and that reload failed too
    await waitFor(() => expect(sent.filter((r) => r.startsWith("/agents/performance"))).toHaveLength(2));
    // the failed reload has settled, so what is on screen now is the final state
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    // AC-23: the numbers already on screen are kept
    expect(card("Total runs")).toHaveTextContent("9");
  });

  it("AC-24: skeleton on first load", async () => {
    answers["30"] = () => new Promise<Response>(() => {});
    renderPage();

    // AC-24: a placeholder stands where the cards and table will be
    expect(screen.getByTestId("agent-performance-loading")).toBeInTheDocument();
    // no numbers or table yet
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    // the period can already be chosen
    expect(screen.getByRole("button", { name: "7 days" })).toBeEnabled();
  });

  it("AC-25: error with Retry, period choice still works", async () => {
    answers["30"] = () => json({}, 500);
    answers["7"] = () => json({}, 500);
    const user = userEvent.setup();
    renderPage();

    // AC-25: the failure is shown
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load agent performance.");

    await user.click(screen.getByRole("button", { name: "7 days" }));
    // AC-25: the period choice keeps working on the error view
    await waitFor(() => expect(sent).toContain("/agents/performance?period=7"));

    answers["7"] = () => json(perf());
    await user.click(await screen.findByRole("button", { name: "Retry" }));

    // AC-25: Retry loads the page
    expect(await loaded()).toBeInTheDocument();
  });

  it.each([
    ["r1", "/repos/r1/pulls"],
    [null, "/"],
  ])("AC-26: empty text, link to Pull Requests (repo %s), period choice usable", async (repoId, href) => {
    nav.repoId = repoId;
    answers["30"] = () => json(perf({ runs: 0 }, { agents: [], deleted_agents: null }));
    renderPage();

    // AC-26: says there is nothing to compare
    expect(await screen.findByText("No completed runs in this period")).toBeInTheDocument();
    // AC-26: and where to start a review
    expect(screen.getByRole("link", { name: "Go to Pull Requests" })).toHaveAttribute("href", href);
    // AC-26: another period can still be picked
    expect(screen.getByRole("button", { name: "7 days" })).toBeEnabled();
  });
});
