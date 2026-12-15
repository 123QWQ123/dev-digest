import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalSkillDashboard } from "@devdigest/shared";
import type { ReactElement } from "react";
import { ApiError } from "@/lib/api-error";
import evalMessages from "@/../messages/en/eval.json";
import { evalCase, evalRun, renderWithProviders as renderBase } from "@/components/evals/test-utils";

const get = vi.fn();
const post = vi.fn();
const del = vi.fn();
const push = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), del: (...a: unknown[]) => del(...a) },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { SkillEvalsTab } from "./SkillEvalsTab";

const renderWithProviders = (ui: ReactElement) => renderBase(ui, evalMessages);

const skillRun = (over = {}) =>
  evalRun({
    owner_kind: "skill",
    agent_id: null,
    agent_name: null,
    agent_version: null,
    skill_id: "s1",
    skill_name: "sql-injection",
    skill_version: 4,
    host_agent_id: "h1",
    host_agent_name: "Alpha",
    host_agent_version: 2,
    ...over,
  });

const HOSTS = [
  { id: "h1", name: "Alpha" },
  { id: "h2", name: "Beta" },
  { id: "h3", name: "Gamma" },
];

type Data = { cases?: unknown[]; dashboard?: Partial<EvalSkillDashboard> };
function serve({ cases = [], dashboard = {} }: Data) {
  get.mockImplementation(async (path: string) => {
    if (path === "/skills/s1/eval-cases") return cases;
    if (path === "/skills/s1/eval-dashboard") {
      return {
        skill_id: "s1",
        skill_name: "sql-injection",
        cases_total: cases.length,
        cases_confirmed: cases.length,
        latest: null,
        deltas: null,
        runs: [],
        dataset_warning: null,
        hosts: HOSTS,
        default_host_agent_id: "h2",
        ...dashboard,
      };
    }
    throw new Error(`unexpected GET ${path}`);
  });
}

const result = (pass: boolean, got: number) => ({
  source: "run" as const,
  duration_ms: null,
  cost_usd: null,
  started_at: "2026-12-10T10:00:00Z",
  run_id: "r1",
  pass,
  found: pass,
  violated: null,
  got_findings: got,
  no_repo_context: false,
  error: null,
});

describe("SkillEvalsTab", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    del.mockReset();
    push.mockReset();
  });
  afterEach(cleanup);

  it("S7/AC-1: lists cases with state, expected/got, severity · category, file range, counter and Run/Edit/Delete per row", async () => {
    serve({
      cases: [
        evalCase({ id: "c1", name: "passes", last_result: result(true, 1) }),
        evalCase({ id: "c2", name: "fails", last_result: result(false, 2), severity: "WARNING", category: "bug" }),
        evalCase({ id: "c3", name: "fresh", severity: null, category: null }),
        evalCase({ id: "c4", name: "unconfirmed", status: "draft" }),
      ],
    });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);

    // Expected: counter counts confirmed cases only (1 of 3), states pass / fail / never run / draft.
    expect(await screen.findByText("1 / 3 passing")).toBeInTheDocument();
    for (const state of ["pass", "fail", "never run", "draft"]) expect(screen.getByText(state)).toBeInTheDocument();
    expect(screen.getByText(/expected 1 finding · got 2 · WARNING · bug/)).toBeInTheDocument();
    expect(screen.getAllByText(/src\/config\.ts:11–12/)).toHaveLength(4);
    for (const name of ["passes", "fails", "fresh", "unconfirmed"]) {
      expect(screen.getByRole("button", { name: `Run case ${name}` })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: `Edit case ${name}` })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: `Delete case ${name}` })).toBeInTheDocument();
    }
  });

  it("S7/AC-2: no cases → empty state names both creation paths and New eval case opens the case page", async () => {
    const user = userEvent.setup();
    serve({});
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    expect(await screen.findByText("No eval cases yet")).toBeInTheDocument();
    expect(screen.getByText(/New eval case.*Turn into eval case.*review that used this skill/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New eval case" }));
    expect(push).toHaveBeenCalledWith("/skills/s1/cases/new");
  });

  it("S7/AC-4: deleting a case shows the change only after the request succeeded", async () => {
    const user = userEvent.setup();
    let cases = [evalCase({ id: "c1", name: "one" }), evalCase({ id: "c2", name: "two" })];
    serve({ cases });
    get.mockImplementation(async (path: string) => {
      if (path === "/skills/s1/eval-cases") return cases;
      return { skill_id: "s1", skill_name: "x", cases_total: 2, cases_confirmed: 2, latest: null, deltas: null, runs: [], dataset_warning: null, hosts: HOSTS, default_host_agent_id: "h1" };
    });
    del.mockImplementation(async () => {
      cases = cases.filter((c) => c.id !== "c1");
    });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    await user.click(await screen.findByRole("button", { name: "Delete case one" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    // Expected: DELETE sent for that case, then the list re-read without it.
    expect(del).toHaveBeenCalledWith("/eval-cases/c1");
    await waitFor(() => expect(screen.queryByText("one")).not.toBeInTheDocument());
    expect(screen.getByText("two")).toBeInTheDocument();
  });

  it("S7/AC-19: host selector is labelled, lists the hosts in the server's A→Z order and preselects the default", async () => {
    serve({ cases: [evalCase()] });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    const select = await screen.findByRole("combobox", { name: "Host agent" });
    // Expected: Alpha, Beta, Gamma; the default host is Beta (h2).
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(select).toHaveValue("h2");
  });

  it("S7/AC-7: Run all evals posts the trials and the selected host", async () => {
    const user = userEvent.setup();
    serve({ cases: [evalCase()] });
    post.mockResolvedValue({ id: "run1" });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    await user.selectOptions(await screen.findByRole("combobox", { name: "Host agent" }), "h3");
    await user.selectOptions(screen.getByRole("combobox", { name: "Trials" }), "3");
    await user.click(screen.getByRole("button", { name: "Run all evals" }));
    expect(post).toHaveBeenCalledWith("/skills/s1/eval-runs", { trials: 3, host_agent_id: "h3" });
  });

  it("S7/AC-10: a 400 reason is shown on the tab", async () => {
    const user = userEvent.setup();
    serve({ cases: [evalCase()] });
    post.mockRejectedValue(new ApiError("Add at least one confirmed eval case", 400, "bad_request"));
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    await user.click(await screen.findByRole("button", { name: "Run all evals" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one confirmed eval case");
  });

  it("S7/AC-11: a 409 shows Run already in progress", async () => {
    const user = userEvent.setup();
    serve({ cases: [evalCase()] });
    post.mockRejectedValue(new ApiError("Run already in progress", 409, "conflict"));
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    await user.click(await screen.findByRole("button", { name: "Run all evals" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Run already in progress");
  });

  it("S7/AC-14: metric cards show the latest run with deltas; dashes before the first done run", async () => {
    serve({
      cases: [evalCase()],
      dashboard: {
        latest: skillRun(),
        deltas: { recall: 0.05, precision: -0.1, grounding_pass_rate: null },
        runs: [skillRun()],
      },
    });
    const { unmount } = renderWithProviders(<SkillEvalsTab skillId="s1" />);
    const cards = within(await screen.findByTestId("eval-metric-cards"));
    expect(cards.getByText("80%")).toBeInTheDocument();
    expect(cards.getByText("+5 pts")).toBeInTheDocument();
    expect(cards.getByText("−10 pts")).toBeInTheDocument();
    unmount();

    serve({ cases: [evalCase()] });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    const empty = within(await screen.findByTestId("eval-metric-cards"));
    // Expected: recall, precision, citation and traces all "—".
    expect(empty.getAllByText("—").length).toBeGreaterThanOrEqual(4);
  });

  it("S7/AC-15: history uses the skill columns and shows the dataset warning when versions differ", async () => {
    serve({
      cases: [evalCase()],
      dashboard: {
        runs: [skillRun({ id: "r2", dataset_version: 3 }), skillRun({ id: "r1", dataset_version: 2 })],
        dataset_warning: { a: 2, b: 3 },
      },
    });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    expect(await screen.findByRole("columnheader", { name: "Skill version" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Host agent" })).toBeInTheDocument();
    expect(screen.getAllByText("Alpha · v2")).toHaveLength(2);
    expect(screen.getByRole("note")).toHaveTextContent("Runs use different eval sets (v2 vs v3)");
  });

  it("S7/AC-16: a running skill run is announced and Run all evals is disabled", async () => {
    serve({ cases: [evalCase()], dashboard: { runs: [skillRun({ status: "running", metrics: null, finished_at: null })] } });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    expect(await screen.findByRole("status")).toHaveTextContent("A skill eval run is in progress.");
    expect(screen.getByRole("button", { name: "Running…" })).toBeDisabled();
  });

  it("S7/AC-17: a case row Run sends the selected host agent", async () => {
    const user = userEvent.setup();
    serve({ cases: [evalCase({ id: "c1", name: "leak" })] });
    post.mockResolvedValue({ id: "chk1" });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    await user.selectOptions(await screen.findByRole("combobox", { name: "Host agent" }), "h1");
    await user.click(screen.getByRole("button", { name: "Run case leak" }));
    expect(post).toHaveBeenCalledWith("/eval-cases/c1/check", { host_agent_id: "h1" });
  });

  it("failed run reason and load error with retry are visible", async () => {
    serve({ cases: [evalCase()], dashboard: { runs: [skillRun({ status: "failed", error: "Skill was deleted", metrics: null })] } });
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Last run failed: Skill was deleted");
    cleanup();

    get.mockReset();
    get.mockRejectedValue(new Error("boom"));
    renderWithProviders(<SkillEvalsTab skillId="s1" />);
    expect(await screen.findByText("Could not load the eval data of this skill.")).toBeInTheDocument();
  });
});
