import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalOverview as Overview } from "@devdigest/shared";
import { NAV } from "@devdigest/ui";
import evalMessages from "../../../../../messages/en/eval.json";
import { evalRun, renderWithProviders } from "@/components/evals/test-utils";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { EvalOverview } from "./EvalOverview";

const overview = (over: Partial<Overview> = {}): Overview => ({
  agents: [
    { agent_id: "a1", agent_name: "Reviewer", model: "gpt-4.1", cases_confirmed: 3, latest: evalRun() },
    { agent_id: "a2", agent_name: "Security", model: "gpt-4.1", cases_confirmed: 0, latest: null },
  ],
  skills: [],
  recent_runs: [evalRun()],
  ...over,
});

describe("EvalOverview", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });
  afterEach(cleanup);

  it("AC-32: nav has the Eval Dashboard item; page lists agents with metrics and recent runs", async () => {
    expect(NAV.flatMap((g) => g.items).find((i) => i.key === "evals")).toMatchObject({ label: "Eval Dashboard", href: "/evals" });
    get.mockResolvedValue(overview());
    renderWithProviders(<EvalOverview />, evalMessages);
    const link = await screen.findByRole("link", { name: "Open Reviewer" });
    expect(link).toHaveAttribute("href", "/evals/a1");
    expect(screen.getByText("v3 · " + new Date("2026-12-10T10:00:00Z").toLocaleDateString() + " · 3/4 passed")).toBeInTheDocument();
    expect(screen.getByText("never run")).toBeInTheDocument();
    expect(screen.getByText("Recent runs")).toBeInTheDocument();
  });

  it("AC-18: Run all agents lists started runs and names the skipped agents", async () => {
    const user = userEvent.setup();
    get.mockResolvedValue(overview());
    post.mockResolvedValue({
      started: [{ agent_id: "a1", agent_name: "Reviewer", run_id: "r9" }],
      skipped: [{ agent_id: "a2", agent_name: "Security", reason: "no confirmed cases" }],
    });
    renderWithProviders(<EvalOverview />, evalMessages);
    await user.click(await screen.findByRole("button", { name: "Run all agents" }));
    expect(post).toHaveBeenCalledWith("/evals/run-all");
    expect(await screen.findByText("1 run started.")).toBeInTheDocument();
    expect(screen.getByText("Skipped (no confirmed eval cases): Security")).toBeInTheDocument();
  });

  it("AC-17: control is disabled while a run is running", async () => {
    get.mockResolvedValue(overview({ recent_runs: [evalRun({ status: "running", metrics: null })] }));
    renderWithProviders(<EvalOverview />, evalMessages);
    expect(await screen.findByRole("button", { name: "Running…" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("An eval run is in progress.");
  });
});
