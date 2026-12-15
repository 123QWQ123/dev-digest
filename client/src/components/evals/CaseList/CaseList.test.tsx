import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalCaseRecord } from "@devdigest/shared";
import { useEvalCases } from "@/lib/hooks/evals";
import { ApiError } from "@/lib/api-error";
import evalMessages from "../../../../messages/en/eval.json"; import { evalCase, renderWithProviders as renderBase } from "@/components/evals/test-utils";
import type { ReactElement } from "react";

const get = vi.fn();
const patch = vi.fn();
const post = vi.fn();
const del = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), patch: (...a: unknown[]) => patch(...a), del: (...a: unknown[]) => del(...a) },
}));

import { CaseList } from "./CaseList";

const renderWithProviders = (ui: ReactElement) => renderBase(ui, evalMessages);

/** Renders the list from a real query, so "shown after the request succeeds" is observable. */
function Harness() {
  const cases = useEvalCases("a1");
  return cases.data ? <CaseList cases={cases.data} /> : null;
}

let server: EvalCaseRecord[];

describe("CaseList", () => {
  beforeEach(() => {
    server = [evalCase({ id: "c1", name: "draft-one", status: "draft" }), evalCase({ id: "c2", name: "other" })];
    post.mockReset().mockResolvedValue({ id: "k1" });
    get.mockReset().mockImplementation(async () => server);
    patch.mockReset().mockImplementation(async (path: string, body: Partial<EvalCaseRecord>) => {
      const id = path.split("/").pop();
      server = server.map((c) => (c.id === id ? { ...c, ...body } : c));
      return server.find((c) => c.id === id);
    });
    del.mockReset().mockImplementation(async (path: string) => {
      server = server.filter((c) => c.id !== path.split("/").pop());
    });
  });
  afterEach(cleanup);

  it("AC-6: confirming a draft patches the status and the list shows it afterwards", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness />);
    expect(await screen.findByText("draft")).toBeInTheDocument();
    expect(screen.getByText("0 / 1 passing")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirm case draft-one" }));
    expect(patch).toHaveBeenCalledWith("/eval-cases/c1", { status: "confirmed" });
    expect(await screen.findByText("0 / 2 passing")).toBeInTheDocument();
    expect(screen.queryByText("draft")).not.toBeInTheDocument();
  });

  it("AC-7: an edit is saved through the modal and delete asks for confirmation first", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness />);
    await user.click(await screen.findByRole("button", { name: "Edit case other" }));

    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText("Name");
    await user.clear(name);
    await user.type(name, "renamed");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(patch).toHaveBeenCalledWith(
      "/eval-cases/c2",
      expect.objectContaining({ name: "renamed", kind: "must_find", file: "src/config.ts", start_line: 11, end_line: 12 }),
    );
    expect(await screen.findByText("renamed")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete case renamed" }));
    expect(del).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(del).toHaveBeenCalledWith("/eval-cases/c2");
    await vi.waitFor(() => expect(screen.queryByText("renamed")).not.toBeInTheDocument());
  });
  it("AC-14: a case reviewed without a repo is marked 'no repo context'", async () => {
    const last = { source: "run" as const, duration_ms: null, cost_usd: null, started_at: "2026-12-10T10:00:00Z", run_id: "r1", pass: true, found: true, violated: null, got_findings: 1, error: null };
    server = [
      evalCase({ id: "c1", name: "manual", last_result: { ...last, no_repo_context: true } }),
      evalCase({ id: "c2", name: "from-pr", last_result: { ...last, no_repo_context: false } }),
    ];
    renderWithProviders(<Harness />);
    // Expected: only the manual case's row carries the marker.
    const manual = (await screen.findByText("manual")).closest("li") as HTMLElement;
    expect(within(manual).getByText("no repo context")).toBeInTheDocument();
    const fromPr = screen.getByText("from-pr").closest("li") as HTMLElement;
    expect(within(fromPr).queryByText("no repo context")).not.toBeInTheDocument();
  });

  const checkResult = (over: Partial<NonNullable<EvalCaseRecord["last_result"]>> = {}) => ({
    source: "check" as const, run_id: null, pass: true, found: true, violated: null, got_findings: 1, no_repo_context: false,
    error: null, duration_ms: 1800, cost_usd: 0.0213, started_at: "2026-12-10T11:00:00Z", ...over,
  });

  it("S6/AC-29: each row, drafts included, has a Run action named after its case", async () => {
    renderWithProviders(<Harness />);
    // Expected: one Run button per row (draft-one is a draft, other is confirmed).
    expect(await screen.findByRole("button", { name: "Run case draft-one" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Run case other" })).toBeEnabled();
  });

  it("S6/AC-49: Run posts a case check for that case only, nothing before the click", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness />);
    await screen.findByText("other");
    expect(post).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Run case other" }));
    // Expected: one POST to the case's check route, with no host (agent case).
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/eval-cases/c2/check", {});
  });

  it("S6/AC-50: a running check disables the control and announces 'Running…' politely, also after a reload", async () => {
    server = [evalCase({ id: "c1", name: "busy", check_running: true }), evalCase({ id: "c2", name: "idle" })];
    renderWithProviders(<Harness />);
    // Expected: only the running case's control is disabled and shows Running…; the status region announces it.
    const busy = (await screen.findByText("busy")).closest("li") as HTMLElement;
    expect(within(busy).getByRole("button", { name: "Run case busy" })).toBeDisabled();
    expect(within(busy).getByText("Running…")).toBeInTheDocument();
    expect(within(busy).getByText("Running case busy…")).toHaveAttribute("aria-live", "polite");
    const idle = screen.getByText("idle").closest("li") as HTMLElement;
    expect(within(idle).getByRole("button", { name: "Run case idle" })).toBeEnabled();
    expect(within(idle).queryByText(/Running case/)).not.toBeInTheDocument();
  });

  it("S6/AC-51: a finished check shows 'Last run passed · expected 1 finding, got 1 · 1.8s · $0.021'; no cost reads '—'", async () => {
    server = [
      evalCase({ id: "c1", name: "with-cost", last_result: checkResult() }),
      evalCase({ id: "c2", name: "no-cost", kind: "must_not_flag", last_result: checkResult({ pass: false, got_findings: 2, cost_usd: null, duration_ms: 400 }) }),
    ];
    renderWithProviders(<Harness />);
    const withCost = (await screen.findByText("with-cost")).closest("li") as HTMLElement;
    expect(within(withCost).getByText("Last run passed")).toBeInTheDocument();
    expect(within(withCost).getByText("· expected 1 finding, got 1 · 1.8s · $0.021")).toBeInTheDocument();
    const noCost = screen.getByText("no-cost").closest("li") as HTMLElement;
    expect(within(noCost).getByText("Last run failed")).toBeInTheDocument();
    expect(within(noCost).getByText("· expected 0 findings, got 2 · 0.4s · —")).toBeInTheDocument();
  });

  it("S6/AC-57: a draft row has Run and shows its check result", async () => {
    const user = userEvent.setup();
    server = [evalCase({ id: "c1", name: "draft-one", status: "draft", last_result: checkResult() })];
    renderWithProviders(<Harness />);
    const row = (await screen.findByText("draft-one")).closest("li") as HTMLElement;
    // Expected: draft badge stays, result line shown, Run works.
    expect(within(row).getByText("draft")).toBeInTheDocument();
    expect(within(row).getByText("Last run passed")).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Run case draft-one" }));
    expect(post).toHaveBeenCalledWith("/eval-cases/c1/check", {});
  });

  it("S6/AC-61: a 404 or 409 answer is shown next to that row's control", async () => {
    const user = userEvent.setup();
    post.mockRejectedValueOnce(new ApiError("Eval case not found", 404, "not_found"));
    post.mockRejectedValueOnce(new ApiError("Case run already in progress", 409, "conflict"));
    renderWithProviders(<Harness />);
    const idle = (await screen.findByText("other")).closest("li") as HTMLElement;
    await user.click(within(idle).getByRole("button", { name: "Run case other" }));
    // Expected: the server sentence appears in an alert inside the same row.
    expect(await within(idle).findByRole("alert")).toHaveTextContent("Eval case not found");
    await user.click(within(idle).getByRole("button", { name: "Run case other" }));
    expect(await within(idle).findByText("Case run already in progress")).toBeInTheDocument();
  });
});
