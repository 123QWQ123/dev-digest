import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalCaseRecord } from "@devdigest/shared";
import { useEvalCases } from "@/lib/hooks/evals";
import evalMessages from "../../../../../../../../../../messages/en/eval.json"; import { evalCase, renderWithProviders as renderBase } from "@/components/evals/test-utils";
import type { ReactElement } from "react";

const get = vi.fn();
const patch = vi.fn();
const del = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), patch: (...a: unknown[]) => patch(...a), del: (...a: unknown[]) => del(...a) },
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
});
