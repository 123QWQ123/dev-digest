import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AgentRunHistoryItem, AgentStats } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/agents.json";
import runsMessages from "../../../../../../../../messages/en/runs.json";
import statsMessages from "../../../../../../../../messages/en/stats.json";

const nav = vi.hoisted(() => {
  let params = new URLSearchParams();
  const listeners = new Set<() => void>();
  return {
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
    usePathname: () => "/agents/a1",
    useRouter: () => ({ replace: (href: string) => nav.set(href.split("?")[1] ?? "") }),
    useSearchParams: () => react.useSyncExternalStore(nav.subscribe, nav.get, nav.get),
  };
});
// Recharts needs layout APIs jsdom lacks — the legend is what we assert on.
vi.mock("@devdigest/ui", async (orig) => ({
  ...(await orig<typeof import("@devdigest/ui")>()),
  Donut: ({
    segments,
    formatValue,
    center,
  }: {
    segments: { label: string; value: number }[];
    formatValue: (v: number) => string;
    center?: string;
  }) => (
    <>
      <p data-testid="ring-centre">{center}</p>
      <ul>
        {segments.map((s) => (
          <li key={s.label}>{`${s.label} ${formatValue(s.value)}`}</li>
        ))}
      </ul>
    </>
  ),
}));

import { StatsTab } from "./StatsTab";

// built from local parts, so the expected days and times do not depend on the machine's time zone
const local = (month: number, day: number, hour: number, minute: number) =>
  new Date(2026, month, day, hour, minute).toISOString();
const FROM = local(11, 24, 12, 0);
const MID = local(11, 24, 16, 0);
const TO = local(11, 24, 20, 0);

const stats = (over: Partial<AgentStats> = {}): AgentStats => ({
  agent_id: "a1",
  agent_name: "Security Reviewer",
  runs: 9,
  findings_total: 12,
  accepted: 4,
  dismissed: 1,
  pending: 7,
  accept_rate: 0.8,
  dismiss_rate: 0.2,
  avg_findings_per_run: 1.5,
  total_cost_usd: 1.5,
  avg_cost_usd: 0.2,
  avg_latency_ms: 12_400,
  findings_by_severity: { CRITICAL: 1, WARNING: 3, SUGGESTION: 3 },
  trend: [],
  period_days: 30,
  period_start: local(10, 24, 12, 0),
  runs_without_cost: 2,
  top_skills: [
    { skill_id: "s1", name: "security-rules", runs: 8, share: 1 },
    { skill_id: "s2", name: "style-guide", runs: 4, share: 0.5 },
  ],
  severity_buckets: [
    { from: FROM, to: MID, CRITICAL: 1, WARNING: 2, SUGGESTION: 0 },
    { from: MID, to: TO, CRITICAL: 0, WARNING: 1, SUGGESTION: 3 },
  ],
  findings_by_category: [
    { category: "security", count: 7 },
    { category: "bug", count: 5 },
  ],
  ...over,
});

const run = (id: string, over: Partial<AgentRunHistoryItem> = {}): AgentRunHistoryItem => ({
  run_id: id,
  ran_at: TO,
  source: "local",
  pr_id: "pr1",
  pr_number: 482,
  tokens: 9119,
  cost_usd: 0.0013,
  findings: 3,
  github_url: null,
  ...over,
});
const runs = (from: number, count: number) => Array.from({ length: count }, (_, i) => run(`run-${from + i}`));

const finding = (id: string, title: string) => ({
  id,
  review_id: "rv",
  severity: "WARNING",
  category: "bug",
  title,
  file: "src/a.ts",
  start_line: 1,
  end_line: 1,
  rationale: "why",
  confidence: 0.9,
  accepted_at: null,
  dismissed_at: null,
});

const trace = {
  config: { agent: "Security Reviewer", version: "1", provider: "openrouter", model: "m1", pr: 482, source: "local" },
  stats: { duration_ms: 8200, tokens_in: 100, tokens_out: 10, findings: 1, grounding: "1/1 passed" },
  prompt_assembly: { system: "s", skills: null, memory: null, specs: null, user: "u" },
  tool_calls: [],
  raw_output: "{}",
  memory_pulled: [],
  specs_read: [],
  log: [],
};

type Answer = () => Response | Promise<Response>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const page =
  (items: AgentRunHistoryItem[], next: string | null = null): Answer =>
  () =>
    json({ items, next_cursor: next });

let statsAnswers: Record<string, Answer>;
let historyAnswers: Record<string, Answer>;
let syncAnswer: Answer;
let sent: string[];

beforeEach(() => {
  nav.set("");
  sent = [];
  statsAnswers = { "30": () => json(stats()) };
  historyAnswers = { first: page([run("run-1")]) };
  syncAnswer = () => json({ ingested: 0, skipped: 0, unreachable: [] });
  vi.stubGlobal("fetch", async (url: string) => {
    const u = new URL(url);
    sent.push(`${u.pathname}${u.search}`);
    if (u.pathname === "/agents/a1/stats") return statsAnswers[u.searchParams.get("period")!]!();
    if (u.pathname === "/agents/a1/stats/runs") return historyAnswers[u.searchParams.get("cursor") ?? "first"]!();
    if (u.pathname === "/ci/refresh") return syncAnswer();
    if (u.pathname === "/runs/run-1/trace") return json(trace);
    if (u.pathname === "/pulls/pr1/reviews") {
      return json([
        { id: "rv1", run_id: "run-1", findings: [finding("f1", "Leaked token")] },
        { id: "rv2", run_id: "run-other", findings: [finding("f2", "Other run finding")] },
      ]);
    }
    return json({}, 404);
  });
});
afterEach(() => vi.unstubAllGlobals());

const renderTab = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NextIntlClientProvider locale="en" messages={{ agents: messages, runs: runsMessages, stats: statsMessages }}>
        <StatsTab agentId="a1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

const tile = (label: string) => screen.getByText(label).parentElement!.parentElement!;
const history = () => screen.getByRole("table", { name: "Run history" });
const historyRows = () => within(history()).getAllByRole("row").slice(1);
const loaded = () => screen.findByRole("table", { name: "Run history" });

describe("Agent StatsTab", () => {
  it("AC-1: picking 7 days requests period=7 and shows its numbers", async () => {
    statsAnswers["7"] = () => json(stats({ runs: 3, period_days: 7 }));
    const user = userEvent.setup();
    renderTab();
    await loaded();

    // the default period is 30 days, for the numbers and for the history
    expect(sent).toEqual(["/agents/a1/stats?period=30", "/agents/a1/stats/runs?period=30"]);
    // the run count of 30 days, labelled with the period
    expect(tile("Runs (30d)")).toHaveTextContent("9");

    await user.click(screen.getByRole("button", { name: "7 days" }));

    // AC-1: the numbers are those of the picked period
    await waitFor(() => expect(tile("Runs (7d)")).toHaveTextContent("3"));
    // AC-1: the history is asked for the same period
    expect(sent).toContain("/agents/a1/stats/runs?period=7");
    // AC-4: the footnote names the period and says that CI runs count
    expect(screen.getByText(/last 7 days.*CI runs count in runs, cost and duration/)).toBeInTheDocument();
  });

  it("AC-5: 2 runs without cost next to the total", async () => {
    renderTab();
    await loaded();

    // AC-5: the known cost of the period
    expect(tile("Total cost")).toHaveTextContent("$1.50");
    // AC-5: the runs it leaves out are counted next to it
    expect(tile("Total cost")).toHaveTextContent("2 runs without cost");
    // average cost over the runs with a known cost
    expect(tile("Avg cost")).toHaveTextContent("$0.200");
    // average duration in seconds
    expect(tile("Avg duration")).toHaveTextContent("12.4 s");
  });

  it("AC-32: the accept rate says how many decided findings it is based on", async () => {
    renderTab();
    await loaded();

    // AC-32: 4 accepted and 1 dismissed
    expect(tile("Accept rate")).toHaveTextContent("based on 5 decided local findings");
  });

  it("AC-6: one dismissed finding reads 0% (0/1) with the small sample label", async () => {
    statsAnswers["30"] = () => json(stats({ accept_rate: 0, accepted: 0, dismissed: 1 }));
    renderTab();
    await loaded();

    // AC-6: the fraction is shown with the rate
    expect(tile("Accept rate")).toHaveTextContent("0% (0/1)");
    // AC-6: and the label of a small sample
    expect(tile("Accept rate")).toHaveTextContent("small sample");
  });

  it("AC-15: lists the skills with their share of local runs, high to low", async () => {
    renderTab();
    await loaded();
    const text = screen.getByText("Top skills").closest("section")!.textContent!;

    // AC-15: name and share of each skill
    expect(text).toContain("security-rules100%");
    // AC-15: the server's high-to-low order is kept
    expect(text.indexOf("security-rules")).toBeLessThan(text.indexOf("style-guide50%"));
  });

  it("AC-16: shows the severity counts of every interval as text, hours for 1 day", async () => {
    nav.set("period=1");
    statsAnswers["1"] = () => json(stats({ period_days: 1 }));
    renderTab();
    await loaded();
    const table = screen.getByRole("table", { name: "Findings by severity per interval" });

    // AC-16: every severity is named, not only coloured
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Interval",
      "Critical",
      "Warning",
      "Suggestion",
    ]);
    // AC-16: one row per interval, oldest first, labelled with local hours
    expect(within(table).getAllByRole("row").slice(1).map((r) => [...r.children].map((c) => c.textContent))).toEqual([
      ["12:00 – 16:00", "1", "2", "0"],
      ["16:00 – 20:00", "0", "1", "3"],
    ]);
    // the total of the panel is the sum of its intervals
    expect(screen.getByText("Findings by severity (7)")).toBeInTheDocument();
  });

  it("AC-17: shows the count and share of local findings per category", async () => {
    renderTab();
    await loaded();

    // AC-17: 7 of 12 findings
    expect(screen.getByText("security 7 · 58%")).toBeInTheDocument();
    // AC-17: 5 of 12 findings
    expect(screen.getByText("bug 5 · 42%")).toBeInTheDocument();
  });

  it("AC-35/AC-36: five rows with count and share", async () => {
    renderTab();
    await loaded();
    const panel = screen.getByText("Findings by category").closest("section")!;

    // AC-35: 7 and 5 of 12; AC-36: the three categories without findings are listed too
    expect(within(panel).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "security 7 · 58%",
      "bug 5 · 42%",
      "perf 0 · 0%",
      "style 0 · 0%",
      "test 0 · 0%",
    ]);
  });

  it("AC-30: 12 in the category ring", async () => {
    renderTab();
    await loaded();
    const panel = screen.getByText("Findings by category").closest("section")!;

    // AC-30: 7 security and 5 bug findings
    expect(within(panel).getByTestId("ring-centre")).toHaveTextContent("12");
  });

  it("shows empty texts in the panels when the period has no counted runs", async () => {
    statsAnswers["30"] = () =>
      json(stats({ runs: 0, accept_rate: null, accepted: 0, dismissed: 0, top_skills: [], severity_buckets: [], findings_by_category: [] }));
    historyAnswers.first = page([]);
    renderTab();

    // an empty history says so instead of showing a table
    expect(await screen.findByText("No completed runs in this period.")).toBeInTheDocument();
    // no skills
    expect(screen.getByText("No skill was in the prompt of a run in this period.")).toBeInTheDocument();
    // no findings by severity
    expect(screen.getByText("No findings in this period.")).toBeInTheDocument();
    // no findings by category
    expect(screen.getByText("No local findings in this period.")).toBeInTheDocument();
    // AC-30: without a ring there is no centre total
    expect(screen.queryByTestId("ring-centre")).not.toBeInTheDocument();
    // no decided findings is a dash, never 0%
    expect(tile("Accept rate")).toHaveTextContent("—");
  });

  it("AC-18: Show more adds 20 runs, then the rest, and shows each run's columns", async () => {
    historyAnswers = {
      first: page(runs(1, 20), "c1"),
      c1: page(runs(21, 20), "c2"),
      c2: page(runs(41, 5)),
    };
    const user = userEvent.setup();
    renderTab();
    await loaded();

    // AC-18: 20 runs at first
    expect(historyRows()).toHaveLength(20);
    // AC-18: time, PR, tokens, cost, findings, source and action of a run
    expect([...historyRows()[0]!.children].map((c) => c.textContent)).toEqual([
      "Dec 24, 20:00",
      "#482",
      "9\u202F119",
      "$0.0013",
      "3",
      "local",
      "View trace",
    ]);

    await user.click(screen.getByRole("button", { name: "Show more" }));
    // AC-18: 20 more
    await waitFor(() => expect(historyRows()).toHaveLength(40));

    await user.click(screen.getByRole("button", { name: "Show more" }));
    // AC-18: the last 5
    await waitFor(() => expect(historyRows()).toHaveLength(45));
    // nothing is left to load
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("AC-18: a failed next page keeps the loaded runs and can be retried", async () => {
    historyAnswers = { first: page(runs(1, 20), "c1"), c1: () => json({}, 500) };
    const user = userEvent.setup();
    renderTab();
    await loaded();

    await user.click(screen.getByRole("button", { name: "Show more" }));

    // the failure has its own line
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the run history.");
    // the runs already loaded stay
    expect(historyRows()).toHaveLength(20);

    historyAnswers.c1 = page(runs(21, 3));
    await user.click(screen.getByRole("button", { name: "Retry" }));

    // Retry loads the page that failed
    await waitFor(() => expect(historyRows()).toHaveLength(23));
  });

  it("AC-19: View trace opens the run trace drawer with that run's findings", async () => {
    const user = userEvent.setup();
    renderTab();
    await loaded();
    const opener = screen.getByRole("button", { name: /View trace/ });

    await user.click(opener);

    // AC-19: the findings of this run are in the drawer
    expect(await screen.findByText("Leaked token")).toBeInTheDocument();
    // findings of other runs of the same PR are not
    expect(screen.queryByText("Other run finding")).not.toBeInTheDocument();

    await user.keyboard("{Escape}");

    // closing the drawer returns focus to the button that opened it
    expect(opener).toHaveFocus();
  });

  it("AC-20: CI row has Open in GitHub, no View trace; without a safe link neither", async () => {
    const ci = { source: "ci", pr_id: null, tokens: null } as const;
    historyAnswers.first = page([
      run("run-2", { ...ci, github_url: "https://github.com/acme/api/actions/runs/1" }),
      run("run-3", { ...ci, cost_usd: null, findings: null }),
      run("run-4", { ...ci, github_url: "javascript:alert(1)" }),
    ]);
    renderTab();
    await loaded();
    const [linked, bare, unsafe] = historyRows();
    const link = within(linked!).getByRole("link", { name: /Open in GitHub/ });

    // AC-20: the link of the CI run
    expect(link).toHaveAttribute("href", "https://github.com/acme/api/actions/runs/1");
    // it opens outside the studio without access to it
    expect([link.getAttribute("target"), link.getAttribute("rel")]).toEqual(["_blank", "noopener noreferrer"]);
    // AC-20: a CI run has no trace to view
    expect(within(history()).queryByRole("button", { name: /View trace/ })).not.toBeInTheDocument();
    // unknown tokens, cost and findings are dashes; the source says CI
    expect([...bare!.children].slice(2, 7).map((c) => c.textContent)).toEqual(["—", "—", "—", "CI", ""]);
    // a link that is not http(s) is never rendered
    expect(within(unsafe!).queryByRole("link")).not.toBeInTheDocument();
  });

  it("AC-22: Sync CI is offered and disabled while pending; AC-23: numbers stay", async () => {
    let answer!: (r: Response) => void;
    syncAnswer = () => new Promise<Response>((resolve) => (answer = resolve));
    const user = userEvent.setup();
    renderTab();
    await loaded();

    await user.click(screen.getByRole("button", { name: "Sync CI" }));
    // AC-22: a running sync cannot be started twice
    expect(screen.getByRole("button", { name: "Sync CI" })).toBeDisabled();

    answer(json({ ingested: 0, skipped: 0, unreachable: ["acme/api"] }));

    // AC-23: the failure is announced
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not sync CI runs. Try again.");
    // AC-22: the stats are loaded again after the answer
    await waitFor(() => expect(sent.filter((r) => r === "/agents/a1/stats?period=30")).toHaveLength(2));
    // AC-23: the numbers stay on screen
    expect(tile("Runs (30d)")).toHaveTextContent("9");
  });

  // the trend line is the only drawing in the panel that ends in a dot
  const trendDot = () => screen.getByText(/Review score — last/).closest("section")!.querySelector("circle");

  it("R4-1: gives every review score with its date as text and hides the line from screen readers", async () => {
    const trend = [
      { label: "2026-12-22", value: 90 },
      { label: "2026-12-23", value: 40 },
      { label: "2026-12-24", value: 70 },
    ];
    statsAnswers["30"] = () => json(stats({ trend }));
    renderTab();
    await loaded();
    const list = screen.getByRole("list", { name: "Review score of each run" });

    // spec, Accessibility: the text has the same numbers as the chart, in the order of the line
    expect(within(list).getAllByRole("listitem").map((i) => i.textContent)).toEqual([
      "2026-12-22: 90",
      "2026-12-23: 40",
      "2026-12-24: 70",
    ]);
    // the drawing itself says nothing to a screen reader, so it is hidden from it
    expect(trendDot()!.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("R4-2: one run in the period shows its numbers without a trend line", async () => {
    statsAnswers["30"] = () => json(stats({ runs: 1, trend: [{ label: "2026-12-24", value: 70 }] }));
    renderTab();
    await loaded();

    // spec edge case: the numbers of the single run are shown
    expect(tile("Runs (30d)")).toHaveTextContent("1");
    // one point is not a trend, and the panel says why
    expect(screen.getByText("At least two runs in this period are needed for a trend.")).toBeInTheDocument();
    // so no line is drawn
    expect(trendDot()).toBeNull();
  });

  it("AC-28: shows the start of the loaded period next to the period choice", async () => {
    renderTab();

    // AC-28: the period and its served start
    expect(await screen.findByText("30 days · Nov 24 – now")).toBeInTheDocument();
  });

  it("AC-34: range, severity intervals, history time and action names of 1 day are 24-hour", async () => {
    nav.set("period=1");
    statsAnswers["1"] = () =>
      json(
        stats({
          period_days: 1,
          period_start: local(11, 23, 14, 20),
          severity_buckets: [
            { from: local(11, 23, 20, 0), to: local(11, 24, 0, 0), CRITICAL: 1, WARNING: 0, SUGGESTION: 0 },
            { from: local(11, 24, 0, 0), to: local(11, 24, 4, 0), CRITICAL: 0, WARNING: 1, SUGGESTION: 0 },
          ],
        }),
      );
    historyAnswers.first = page([
      run("run-1", { ran_at: local(11, 23, 23, 59) }),
      run("run-2", {
        ran_at: local(11, 24, 0, 0),
        source: "ci",
        pr_id: null,
        github_url: "https://github.com/acme/api/actions/runs/1",
      }),
    ]);
    renderTab();
    await loaded();
    const intervals = within(screen.getByRole("table", { name: "Findings by severity per interval" }))
      .getAllByRole("rowheader")
      .map((h) => h.textContent);

    // AC-28: a one-day range starts with a time of day
    expect(screen.getByText("1 day · Dec 23 14:20 – now")).toBeInTheDocument();
    // AC-34: the intervals of findings by severity, midnight as "00:00"
    expect(intervals).toEqual(["20:00 – 00:00", "00:00 – 04:00"]);
    // AC-34: the time column of the run history
    expect(historyRows().map((r) => r.children[0]!.textContent)).toEqual(["Dec 23, 23:59", "Dec 24, 00:00"]);
    // AC-34: the same time in the accessible name of View trace
    expect(screen.getByRole("button", { name: "View trace, Dec 23, 23:59" })).toBeInTheDocument();
    // AC-34: and of Open in GitHub
    expect(screen.getByRole("link", { name: "Open in GitHub, Dec 24, 00:00" })).toBeInTheDocument();
  });

  it("AC-24: skeleton on first load", () => {
    statsAnswers["30"] = () => new Promise<Response>(() => {});
    renderTab();

    // AC-24: a placeholder stands where the cards and tables will be
    expect(screen.getByTestId("agent-stats-loading")).toBeInTheDocument();
    // no table yet
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    // AC-28: the range belongs to loaded numbers
    expect(screen.queryByText(/– now/)).not.toBeInTheDocument();
    // the period can already be chosen
    expect(screen.getByRole("button", { name: "7 days" })).toBeEnabled();
  });

  it("AC-25: error with Retry, period choice still works", async () => {
    statsAnswers["30"] = () => json({}, 500);
    statsAnswers["7"] = () => json({}, 500);
    const user = userEvent.setup();
    renderTab();

    // AC-25: the failure is shown
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load agent stats.");
    // AC-28: a failed first load has no range
    expect(screen.queryByText(/– now/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "7 days" }));
    // AC-25: the period choice keeps working on the error view
    await waitFor(() => expect(sent).toContain("/agents/a1/stats?period=7"));

    statsAnswers["7"] = () => json(stats({ period_days: 7 }));
    await user.click(await screen.findByRole("button", { name: "Retry" }));

    // AC-25: Retry loads the tab
    expect(await loaded()).toBeInTheDocument();
  });

  it("R5-1: while another period loads, numbers, intervals and history stay with their own range", async () => {
    nav.set("period=1");
    statsAnswers["1"] = () => json(stats({ period_days: 1, period_start: local(11, 23, 14, 20) }));
    let answer!: (r: Response) => void;
    statsAnswers["30"] = () => new Promise<Response>((resolve) => (answer = resolve));
    const user = userEvent.setup();
    renderTab();
    await loaded();

    await user.click(screen.getByRole("button", { name: "30 days" }));

    // R5-1: the new choice shows at once
    expect(screen.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
    // R5-1: the 1-day range stays with the 1-day numbers
    expect(screen.getByText("1 day · Dec 23 14:20 – now")).toBeInTheDocument();
    // R5-1: whose tiles still name 1 day
    expect(tile("Runs (1d)")).toHaveTextContent("9");
    const intervals = within(screen.getByRole("table", { name: "Findings by severity per interval" }))
      .getAllByRole("rowheader")
      .map((h) => h.textContent);
    // R5-1: the intervals are still those of 1 day, written as times of day
    expect(intervals).toEqual(["12:00 – 16:00", "16:00 – 20:00"]);
    // R5-1: the run history of the shown period stays too
    expect(historyRows()).toHaveLength(1);
    // R5-1: runs of 30 days must not appear under the 1-day range, so they are not asked for yet
    expect(sent).not.toContain("/agents/a1/stats/runs?period=30");

    answer(json(stats()));

    // R5-1: the range moves on together with the new numbers
    expect(await screen.findByText("30 days · Nov 24 – now")).toBeInTheDocument();
    // R5-1: and then the history follows
    await waitFor(() => expect(sent).toContain("/agents/a1/stats/runs?period=30"));
  });
});
