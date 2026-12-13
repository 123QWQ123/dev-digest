import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import type { EvalAgentDashboard } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import evalMessages from "../../../../../../messages/en/eval.json";
import { evalRun, renderWithProviders } from "@/components/evals/test-utils";

const get = vi.fn();
vi.mock("@/lib/api", () => ({ API_BASE: "http://api.test", api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { AgentEvalDashboard } from "./AgentEvalDashboard";

const dash = (over: Partial<EvalAgentDashboard> = {}): EvalAgentDashboard => ({
  agent_id: "a1",
  agent_name: "Reviewer",
  cases_total: 3,
  cases_confirmed: 3,
  latest: evalRun(),
  deltas: null,
  drops: [],
  trend: [],
  runs: [evalRun()],
  dataset_warning: null,
  ...over,
});

describe("AgentEvalDashboard", () => {
  beforeEach(() => get.mockReset());
  afterEach(cleanup);

  it("AC-36: a drop from the server shows a banner naming metric and size", async () => {
    get.mockResolvedValue(dash({ drops: [{ metric: "recall", points: 15 }] }));
    renderWithProviders(<AgentEvalDashboard agentId="a1" />, evalMessages);
    expect(await screen.findByRole("alert")).toHaveTextContent("Recall dropped by 15 pts vs the previous run.");
  });

  it("no done runs → empty state, history still rendered", async () => {
    get.mockResolvedValue(dash());
    renderWithProviders(<AgentEvalDashboard agentId="a1" />, evalMessages);
    expect(await screen.findByText("No finished runs yet")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("load error → retry state", async () => {
    get.mockRejectedValueOnce(new ApiError("down", 500));
    renderWithProviders(<AgentEvalDashboard agentId="a1" />, evalMessages);
    expect(await screen.findByText("Could not load the eval dashboard.")).toBeInTheDocument();
  });
});
