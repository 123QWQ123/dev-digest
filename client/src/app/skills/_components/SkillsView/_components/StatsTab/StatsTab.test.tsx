import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SkillStats } from "@devdigest/shared";
import messages from "../../../../../../../messages/en/skills.json";
import statsMessages from "../../../../../../../messages/en/stats.json";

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
    usePathname: () => "/skills/s1",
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

const stats = (over: Partial<SkillStats> = {}): SkillStats => ({
  skill_id: "s1",
  window_days: 30,
  // local parts, so the expected day does not depend on the machine's time zone
  period_start: new Date(2026, 10, 24, 12, 0).toISOString(),
  used_by: [
    { id: "a1", name: "Test Quality Reviewer", enabled: true },
    { id: "a2", name: "Security Reviewer", enabled: false },
  ],
  agent_runs: 7,
  runs_with_skill: 5,
  pull_rate: 5 / 7,
  accept_rate: 0.74,
  accepted: 14,
  dismissed: 5,
  findings: 12,
  findings_by_category: [
    { category: "test", count: 9 },
    { category: "bug", count: 3 },
  ],
  ...over,
});

type Answer = () => Response | Promise<Response>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let answers: Record<string, Answer>;
let sent: string[];

beforeEach(() => {
  nav.set("tab=stats");
  sent = [];
  answers = { "30": () => json(stats()) };
  vi.stubGlobal("fetch", async (url: string) => {
    const u = new URL(url);
    sent.push(`${u.pathname}${u.search}`);
    return answers[u.searchParams.get("period")!]!();
  });
});
afterEach(() => vi.unstubAllGlobals());

const renderTab = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NextIntlClientProvider locale="en" messages={{ skills: messages, stats: statsMessages }}>
        <StatsTab skillId="s1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

const tile = (label: string) => screen.getByText(label).parentElement!.parentElement!;
const openLinks = () => screen.getAllByRole("link", { name: "Open" });

describe("Skill StatsTab", () => {
  it("shows usage tiles, agents with Open links and findings by category with their share", async () => {
    renderTab();

    // pull frequency: 5 of 7 runs
    expect(await screen.findByText("71")).toBeInTheDocument();
    // accept rate over the decided findings
    expect(tile("Accept rate")).toHaveTextContent("74%");
    // findings of the period's runs
    expect(tile("Findings (30d)")).toHaveTextContent("12");
    // an agent whose link is switched off is marked
    expect(screen.getByText("unticked")).toBeInTheDocument();
    // categories are listed with their counts and shares
    expect(screen.getByText("test 9 · 75%")).toBeInTheDocument();
    // skill stats leave CI runs out, and the tab says so
    expect(screen.getByText(/CI runs are not counted, because they do not record skills/)).toBeInTheDocument();
    // Sync CI cannot change these numbers, so it is not offered
    expect(screen.queryByRole("button", { name: "Sync CI" })).not.toBeInTheDocument();
  });

  it("R7-1: the agent icons of Agents using this skill are hidden from screen readers", async () => {
    renderTab();
    await screen.findByText("Findings (30d)");
    // one row per agent; the icon has no role or name, so it is found by test id in the agent's own row
    const names = ["Test Quality Reviewer", "Security Reviewer"].map((name) => screen.getByText(name));
    const icons = names.map((name) => within(name.parentElement!).getByTestId("agent-icon"));

    // R7-1: decorative, the name beside it says who it is, switched-off links included
    icons.forEach((icon) => expect(icon).toHaveAttribute("aria-hidden", "true"));
    // R7-1: only the icon is hidden, the agent's name is still read
    names.forEach((name) => expect(name.closest('[aria-hidden="true"]')).toBeNull());
  });

  it("AC-35/AC-36: five rows with count and share", async () => {
    renderTab();
    await screen.findByText("Findings (30d)");
    const panel = screen.getByText("Findings by category").closest("section")!;

    // AC-35: 3 and 9 of 12; AC-36: all five in the fixed order, although "test" is served first
    expect(within(panel).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "security 0 · 0%",
      "bug 3 · 25%",
      "perf 0 · 0%",
      "style 0 · 0%",
      "test 9 · 75%",
    ]);
  });

  it("AC-30: 12 in the category ring", async () => {
    renderTab();
    await screen.findByText("Findings (30d)");
    const panel = screen.getByText("Findings by category").closest("section")!;

    // AC-30: 9 test and 3 bug findings
    expect(within(panel).getByTestId("ring-centre")).toHaveTextContent("12");
  });

  it("shows dashes and empty states when there are no runs yet", async () => {
    answers["30"] = () =>
      json(
        stats({
          used_by: [],
          agent_runs: 0,
          runs_with_skill: 0,
          pull_rate: null,
          accept_rate: null,
          accepted: 0,
          dismissed: 0,
          findings: 0,
          findings_by_category: [],
        }),
      );
    renderTab();

    // neither rate has anything to divide by
    expect(await screen.findAllByText("—")).toHaveLength(2);
    // no agent links the skill
    expect(screen.getByText("No agent links this skill yet.")).toBeInTheDocument();
    // no findings to split
    expect(screen.getByText("No findings from runs that used this skill yet.")).toBeInTheDocument();
  });

  it("AC-1: picking 7 days requests period=7 and shows its numbers", async () => {
    answers["7"] = () => json(stats({ window_days: 7, findings: 3 }));
    const user = userEvent.setup();
    renderTab();
    await screen.findByText("Findings (30d)");

    await user.click(screen.getByRole("button", { name: "7 days" }));

    // AC-1: the numbers are those of the picked period
    await waitFor(() => expect(tile("Findings (7d)")).toHaveTextContent("3"));
    // the default period first, then the picked one
    expect(sent).toEqual(["/skills/s1/stats?period=30", "/skills/s1/stats?period=7"]);
  });

  it("AC-32: the accept rate says how many decided findings it is based on", async () => {
    renderTab();
    await screen.findByText("Findings (30d)");

    // AC-32: 14 accepted and 5 dismissed
    expect(tile("Accept rate")).toHaveTextContent("based on 19 decided local findings");
  });

  it("AC-6: one dismissed finding reads 0% (0/1) with the small sample label", async () => {
    answers["30"] = () => json(stats({ accept_rate: 0, accepted: 0, dismissed: 1 }));
    renderTab();
    await screen.findByText("Findings (30d)");

    // AC-6: the fraction is shown with the rate
    expect(tile("Accept rate")).toHaveTextContent("0% (0/1)");
    // AC-6: and the label of a small sample
    expect(tile("Accept rate")).toHaveTextContent("small sample");
  });

  it("AC-21: Open goes to the agent's Stats tab with the same period", async () => {
    nav.set("tab=stats&period=7");
    answers["7"] = () => json(stats({ window_days: 7 }));
    renderTab();
    await screen.findByText("Findings (7d)");

    // AC-21: the agent's Stats tab, same period
    expect(openLinks().map((l) => l.getAttribute("href"))).toEqual([
      "/agents/a1?tab=stats&period=7",
      "/agents/a2?tab=stats&period=7",
    ]);
  });

  it("AC-28: shows the start of the loaded period next to the period choice", async () => {
    renderTab();

    // AC-28: the period and its served start
    expect(await screen.findByText("30 days · Nov 24 – now")).toBeInTheDocument();
  });

  it("AC-24: skeleton on first load", () => {
    answers["30"] = () => new Promise<Response>(() => {});
    renderTab();

    // AC-24: a placeholder stands where the cards will be
    expect(screen.getByTestId("skill-stats-loading")).toBeInTheDocument();
    // the period can already be chosen
    expect(screen.getByRole("button", { name: "7 days" })).toBeEnabled();
    // AC-28: the range belongs to loaded numbers
    expect(screen.queryByText(/– now/)).not.toBeInTheDocument();
  });

  it("AC-25: error with Retry, period choice still works", async () => {
    answers["30"] = () => json({}, 500);
    answers["7"] = () => json({}, 500);
    const user = userEvent.setup();
    renderTab();

    // AC-25: the failure is shown
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load skill stats.");
    // AC-28: a failed first load has no range
    expect(screen.queryByText(/– now/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "7 days" }));
    // AC-25: the period choice keeps working on the error view
    await waitFor(() => expect(sent).toContain("/skills/s1/stats?period=7"));

    answers["7"] = () => json(stats({ window_days: 7 }));
    await user.click(await screen.findByRole("button", { name: "Retry" }));

    // AC-25: Retry loads the tab
    expect(await screen.findByText("Findings (7d)")).toBeInTheDocument();
  });

  it("R5-1: while another period loads, the numbers on screen keep their own range", async () => {
    let answer!: (r: Response) => void;
    answers["7"] = () => new Promise<Response>((resolve) => (answer = resolve));
    const user = userEvent.setup();
    renderTab();
    await screen.findByText("Findings (30d)");

    await user.click(screen.getByRole("button", { name: "7 days" }));

    // R5-1: the new choice shows at once
    expect(screen.getByRole("button", { name: "7 days" })).toHaveAttribute("aria-pressed", "true");
    // R5-1: the 30-day range stays
    expect(screen.getByText("30 days · Nov 24 – now")).toBeInTheDocument();
    // R5-1: next to the 30-day numbers
    expect(tile("Findings (30d)")).toHaveTextContent("12");

    answer(json(stats({ window_days: 7, findings: 3, period_start: new Date(2026, 11, 17, 12, 0).toISOString() })));

    // R5-1: the range moves on together with the new numbers
    expect(await screen.findByText("7 days · Dec 17 – now")).toBeInTheDocument();
    // R5-1: which are those of 7 days
    expect(tile("Findings (7d)")).toHaveTextContent("3");
  });
});
