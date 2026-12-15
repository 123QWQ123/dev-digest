import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import messages from "../../../../../../messages/en/eval.json";
import { ApiError } from "@/lib/api-error";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { TurnIntoEvalCase } from "./TurnIntoEvalCase";

const PREVIEW = {
  name: "Hardcoded Stripe secret key",
  kind: "must_find",
  status: "confirmed",
  file: "src/config.ts",
  start_line: 11,
  end_line: 12,
  severity: "CRITICAL",
  category: "security",
  diff_excerpt: "+  stripeKey: 'sk_live_x'",
  owner_options: [{ kind: "agent", id: "a1", name: "Reviewer" }],
};

const SKILL_ID = "7d0d1f5e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const WITH_SKILLS = {
  ...PREVIEW,
  owner_options: [
    { kind: "agent", id: "a1", name: "Reviewer" },
    { kind: "skill", id: SKILL_ID, name: "sql-injection" },
  ],
};

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="en" messages={{ eval: messages }}>
      <QueryClientProvider client={qc}>
        <TurnIntoEvalCase findingId="f1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("TurnIntoEvalCase", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });
  afterEach(cleanup);

  it("AC-4: shows the preview and saves nothing until 'Save case'", async () => {
    get.mockResolvedValue(PREVIEW);
    post.mockResolvedValue({ id: "c1" });
    const user = userEvent.setup();
    renderIt();
    expect(get).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));
    expect(await screen.findByText("Hardcoded Stripe secret key")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/findings/f1/eval-case/preview");
    expect(screen.getByText("Must find")).toBeInTheDocument();
    expect(screen.getByText("src/config.ts")).toBeInTheDocument();
    expect(screen.getByText("11–12")).toBeInTheDocument();
    expect(screen.getByText("CRITICAL · security")).toBeInTheDocument();
    expect(screen.getByText("+ stripeKey: 'sk_live_x'")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Save case" }));
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/findings/f1/eval-case");
    expect(await screen.findByText("Case saved to the agent's eval set.")).toBeInTheDocument();
  });

  it("AC-5: a server refusal is shown in an alert, Save stays disabled, Retry reloads", async () => {
    get.mockRejectedValueOnce(new ApiError("Finding is not accepted or dismissed", 409, "conflict"));
    get.mockResolvedValueOnce(PREVIEW);
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Finding is not accepted or dismissed");
    expect(screen.getByRole("button", { name: "Save case" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("src/config.ts")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save case" })).toBeEnabled();
  });

  const SAVED = {
    id: "c1", name: "Hardcoded Stripe secret key", kind: "must_find", check_running: false, last_result: null,
  };
  const CHECKED = {
    source: "check", run_id: null, pass: true, found: true, violated: null, got_findings: 1, no_repo_context: false,
    error: null, duration_ms: 1800, cost_usd: 0.0213, started_at: "2026-12-10T11:00:00Z",
  };
  let caseRecord: Record<string, unknown>;
  const serve = () =>
    get.mockImplementation(async (path: string) => (path === "/eval-cases/c1" ? caseRecord : PREVIEW));

  it("S6/AC-58: 'Run case' appears only after Save; the run's progress and result show in the open dialog", async () => {
    caseRecord = { ...SAVED };
    serve();
    post.mockImplementation(async (path: string) => (path === "/eval-cases/c1/check" ? { id: "k1" } : SAVED));
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));
    await screen.findByText("src/config.ts");
    // Expected: no Run case before the save.
    expect(screen.queryByRole("button", { name: /^Run case/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save case" }));
    const run = await screen.findByRole("button", { name: "Run case Hardcoded Stripe secret key" });
    expect(screen.getByText("never run")).toBeInTheDocument();
    // Expected: the check is started only by the click.
    expect(post).not.toHaveBeenCalledWith("/eval-cases/c1/check", expect.anything());
    caseRecord = { ...SAVED, check_running: true };
    await user.click(run);
    expect(post).toHaveBeenCalledWith("/eval-cases/c1/check", {});
    // Expected: dialog stays open and shows Running… until the result arrives.
    expect(await screen.findByText("Running…")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    caseRecord = { ...SAVED, last_result: CHECKED };
    expect(await screen.findByText("Last run passed", {}, { timeout: 4000 })).toBeInTheDocument();
    // S6/AC-51: result line in the dialog.
    expect(screen.getByText("· expected 1 finding, got 1 · 1.8s · $0.021")).toBeInTheDocument();
  }, 10000);

  it("S6/AC-59: 'Run on save' is off on open; switching it on makes Save start a check of the saved case", async () => {
    caseRecord = { ...SAVED };
    serve();
    post.mockImplementation(async (path: string) => (path === "/eval-cases/c1/check" ? { id: "k1" } : SAVED));
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));
    const toggle = await screen.findByRole("switch", { name: "Run on save" });
    // Expected: off by default.
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);
    await user.click(screen.getByRole("button", { name: "Save case" }));
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/eval-cases/c1/check", {}));
    expect(post).toHaveBeenNthCalledWith(1, "/findings/f1/eval-case");

    // Expected: reopening starts with the switch off again (not remembered).
    await user.click(screen.getByText("Close"));
    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));
    expect(await screen.findByRole("switch", { name: "Run on save" })).toHaveAttribute("aria-checked", "false");
  });

  it("S7/AC-6: the owner choice is shown only when the review had skills, defaults to the agent, and Save sends the chosen skill", async () => {
    get.mockResolvedValue(WITH_SKILLS);
    post.mockResolvedValue({ id: "c9", owner_kind: "skill", name: "n", kind: "must_find", check_running: false, last_result: null });
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));
    const owner = await screen.findByRole("combobox", { name: "Add the case to" });
    // Expected: agent first and preselected, then the review's skills.
    expect(within(owner).getAllByRole("option").map((o) => o.textContent)).toEqual(["Agent: Reviewer", "Skill: sql-injection"]);
    expect(owner).toHaveValue(`agent:a1`);

    await user.selectOptions(owner, `skill:${SKILL_ID}`);
    await user.click(screen.getByRole("button", { name: "Save case" }));
    expect(post).toHaveBeenCalledWith("/findings/f1/eval-case", { owner_kind: "skill", owner_id: SKILL_ID });
    expect(await screen.findByText("Case saved to the skill's eval set.")).toBeInTheDocument();
  });

  it("S7/AC-6: a review without skills offers no owner selector", async () => {
    get.mockResolvedValue(PREVIEW);
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));
    await screen.findByText("src/config.ts");
    expect(screen.queryByRole("combobox", { name: "Add the case to" })).not.toBeInTheDocument();
  });
});
