import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalAgentDashboard } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import evalMessages from "../../../../../../../../messages/en/eval.json"; import { evalCase, evalRun, renderWithProviders as renderBase } from "@/components/evals/test-utils";
import type { ReactElement } from "react";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { EvalsTab } from "./EvalsTab";

const renderWithProviders = (ui: ReactElement) => renderBase(ui, evalMessages);

type Data = { cases?: unknown[]; runs?: unknown[]; dashboard?: Partial<EvalAgentDashboard> };
function serve({ cases = [], runs = [], dashboard = {} }: Data) {
  get.mockImplementation(async (path: string) => {
    if (path.endsWith("/eval-cases")) return cases;
    if (path.endsWith("/eval-runs")) return runs;
    if (path.endsWith("/eval-dashboard")) return { latest: null, deltas: null, runs, ...dashboard };
    throw new Error(`unexpected GET ${path}`);
  });
}

describe("EvalsTab", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });
  afterEach(cleanup);

  it("AC-30: no cases → empty state names both creation paths", async () => {
    serve({});
    renderWithProviders(<EvalsTab agentId="a1" />);
    expect(await screen.findByText("No eval cases yet")).toBeInTheDocument();
    expect(screen.getByText(/Turn into eval case/)).toBeInTheDocument();
    expect(screen.getByText(/New eval case/)).toBeInTheDocument();
  });

  it("AC-28/29/31: metrics with deltas, case states with expected/got, passing counter, history + dashboard link", async () => {
    const pass = { source: "run" as const, duration_ms: null, cost_usd: null, started_at: "2026-12-10T10:00:00Z", run_id: "r1", pass: true, found: true, violated: null, got_findings: 1, no_repo_context: false, error: null };
    const fail = { source: "run" as const, duration_ms: null, cost_usd: null, started_at: "2026-12-10T10:00:00Z", run_id: "r1", pass: false, found: false, violated: null, got_findings: 2, no_repo_context: false, error: null };
    serve({
      cases: [
        evalCase({ id: "c1", name: "passes", last_result: pass }),
        evalCase({ id: "c2", name: "fails", last_result: fail, severity: "WARNING", category: "bug" }),
        evalCase({ id: "c3", name: "fresh" }),
        evalCase({ id: "c4", name: "unconfirmed", status: "draft" }),
      ],
      runs: [evalRun()],
      dashboard: { latest: evalRun(), deltas: { recall: 0.05, precision: -0.1, grounding_pass_rate: null } },
    });
    renderWithProviders(<EvalsTab agentId="a1" />);

    expect(await screen.findByText("1 / 3 passing")).toBeInTheDocument();
    const cards = within(await screen.findByTestId("eval-metric-cards"));
    expect(cards.getByText("80%")).toBeInTheDocument();
    expect(cards.getByText("+5 pts")).toBeInTheDocument();
    expect(cards.getByText("−10 pts")).toBeInTheDocument();

    // Every case state is shown on its row.
    for (const state of ["pass", "fail", "never run", "draft"]) expect(screen.getByText(state)).toBeInTheDocument();
    expect(screen.getByText(/expected 1 finding · got 2 · WARNING · bug/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm case unconfirmed" })).toBeInTheDocument();

    expect(screen.getByRole("columnheader", { name: "Recall" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View full dashboard" })).toHaveAttribute("href", "/evals/a1");
  });

  it("AC-17: while a run is running the control is disabled and the status is announced", async () => {
    serve({ cases: [evalCase()], runs: [evalRun({ status: "running", metrics: null, finished_at: null })] });
    renderWithProviders(<EvalsTab agentId="a1" />);
    expect(await screen.findByRole("status")).toHaveTextContent("An eval run is in progress.");
    expect(screen.getByRole("button", { name: "Running…" })).toBeDisabled();
  });

  it("AC-16: a failed latest run shows its reason", async () => {
    serve({ cases: [evalCase()], runs: [evalRun({ status: "failed", error: "Provider unavailable", metrics: null })] });
    renderWithProviders(<EvalsTab agentId="a1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Last run failed: Provider unavailable");
  });

  it("AC-19: a 409 on start shows the server text and reloads the run list", async () => {
    serve({ cases: [evalCase()], runs: [evalRun()] });
    post.mockRejectedValue(new ApiError("Run already in progress", 409, "conflict"));
    const user = userEvent.setup();
    renderWithProviders(<EvalsTab agentId="a1" />);
    const runLoads = () => get.mock.calls.filter(([path]) => String(path).endsWith("/eval-runs")).length;
    const start = await screen.findByRole("button", { name: "Run all evals" });
    const before = runLoads();
    await user.click(start);
    // The start request carries the default single trial.
    expect(post).toHaveBeenCalledWith("/agents/a1/eval-runs", { trials: 1 });
    // The server's 409 text is shown to the user.
    expect(await screen.findByRole("alert")).toHaveTextContent("Run already in progress");
    // The running run another tab started is fetched, so the list shows it.
    await waitFor(() => expect(runLoads()).toBeGreaterThan(before));
  });
});
