import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalCaseRecord } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import evalMessages from "../../../../messages/en/eval.json";
import { evalCase, renderWithProviders as renderBase } from "@/components/evals/test-utils";
import type { ReactElement } from "react";

const get = vi.fn();
const patch = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: {
    get: (...a: unknown[]) => get(...a),
    patch: (...a: unknown[]) => patch(...a),
    post: (...a: unknown[]) => post(...a),
  },
}));

import { CaseEditModal } from "./CaseEditModal";

const renderWithProviders = (ui: ReactElement) => renderBase(ui, evalMessages);

const checkResult = (over: Partial<NonNullable<EvalCaseRecord["last_result"]>> = {}) => ({
  source: "check" as const, run_id: null, pass: true, found: true, violated: null, got_findings: 1, no_repo_context: false,
  error: null, duration_ms: 1800, cost_usd: 0.0213, started_at: "2026-12-10T11:00:00Z", ...over,
});

let record: EvalCaseRecord;

describe("CaseEditModal", () => {
  beforeEach(() => {
    record = evalCase({ id: "c1", name: "stripe-key-leak" });
    get.mockReset().mockImplementation(async () => record);
    patch.mockReset().mockResolvedValue(record);
    post.mockReset().mockResolvedValue({ id: "k1" });
  });
  afterEach(cleanup);

  it("S6/AC-60: opening a never-run case shows 'never run' and a Run case action; no request before the user acts", async () => {
    renderWithProviders(<CaseEditModal evalCase={record} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog");
    // Expected: "never run" line and an enabled "Run case" button; nothing posted.
    expect(within(dialog).getByText("never run")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Run case stripe-key-leak" })).toBeEnabled();
    expect(post).not.toHaveBeenCalled();
    expect(patch).not.toHaveBeenCalled();
  });

  it("S6/AC-51: the editor shows the last check as 'Last run passed · expected 1 finding, got 1 · 1.8s · $0.021'", async () => {
    record = { ...record, last_result: checkResult() };
    renderWithProviders(<CaseEditModal evalCase={record} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Last run passed")).toBeInTheDocument();
    expect(within(dialog).getByText("· expected 1 finding, got 1 · 1.8s · $0.021")).toBeInTheDocument();
  });

  it("S6/AC-50: while the case's check runs, Run case is disabled and shows Running…", async () => {
    record = { ...record, check_running: true };
    renderWithProviders(<CaseEditModal evalCase={record} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Run case stripe-key-leak" })).toBeDisabled();
    expect(within(dialog).getByText("Running…")).toBeInTheDocument();
  });

  it("S6/AC-61: a refused run shows the server's sentence next to the control", async () => {
    const user = userEvent.setup();
    post.mockRejectedValueOnce(new ApiError("Agent not found", 404, "not_found"));
    renderWithProviders(<CaseEditModal evalCase={record} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Run case stripe-key-leak" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Agent not found");
  });

  it("S6/AC-59: 'Run on save' is off on open; off → save starts no run; on → save runs the case; not remembered", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { unmount } = renderWithProviders(<CaseEditModal evalCase={record} onClose={onClose} />);
    let dialog = await screen.findByRole("dialog");
    // Expected: off on open.
    expect(within(dialog).getByRole("switch", { name: "Run on save" })).toHaveAttribute("aria-checked", "false");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(patch).toHaveBeenCalledTimes(1);
    expect(post).not.toHaveBeenCalled();
    unmount();

    // Expected: reopened → off again; switching it on makes the save start a check of this case.
    renderWithProviders(<CaseEditModal evalCase={record} onClose={onClose} />);
    dialog = await screen.findByRole("dialog");
    const toggle = within(dialog).getByRole("switch", { name: "Run on save" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/eval-cases/c1/check", {}));
    expect(patch).toHaveBeenCalledTimes(2);
  });

  it("S6/AC-59: a failed save starts no run", async () => {
    const user = userEvent.setup();
    patch.mockRejectedValueOnce(new ApiError("bad", 400, "bad_request"));
    renderWithProviders(<CaseEditModal evalCase={record} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("switch", { name: "Run on save" }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("bad")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});
