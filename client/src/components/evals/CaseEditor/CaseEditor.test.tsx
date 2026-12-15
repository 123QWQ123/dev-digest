import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api-error";
import evalMessages from "../../../../messages/en/eval.json";
import { renderWithProviders } from "@/components/evals/test-utils";

const post = vi.fn();
vi.mock("@/lib/api", () => ({ API_BASE: "http://api.test", api: { post: (...a: unknown[]) => post(...a) } }));

import { CaseEditor } from "./CaseEditor";

describe("CaseEditor", () => {
  beforeEach(() => post.mockReset());
  afterEach(cleanup);

  it("AC-8: saves the typed case for the agent and reports success", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    post.mockResolvedValue({ id: "c1" });
    renderWithProviders(<CaseEditor owner={{ kind: "agent", id: "a1" }} onSaved={onSaved} onCancel={() => {}} />, evalMessages);
    await user.type(screen.getByLabelText("Name"), "key-leak");
    await user.click(screen.getByLabelText("Diff"));
    await user.paste("+++ b/src/config.ts\n+x");
    await user.type(screen.getByLabelText("File"), "src/config.ts");
    await user.click(screen.getByRole("button", { name: "Save case" }));
    expect(post).toHaveBeenCalledWith(
      "/agents/a1/eval-cases",
      expect.objectContaining({ name: "key-leak", kind: "must_find", file: "src/config.ts", start_line: 1, end_line: 1 }),
    );
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it("AC-9: a 400 shows each error next to its field, keeps values and focuses the first invalid field", async () => {
    const user = userEvent.setup();
    post.mockRejectedValueOnce(
      new ApiError("Invalid case", 400, "bad_request", { fields: { name: "Name is required", lines: "End line must not precede start line" } }),
    );
    renderWithProviders(<CaseEditor owner={{ kind: "agent", id: "a1" }} onSaved={() => {}} onCancel={() => {}} />, evalMessages);
    await user.type(screen.getByLabelText("File"), "src/a.ts");
    await user.click(screen.getByRole("button", { name: "Save case" }));
    const name = screen.getByLabelText("Name");
    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(name).toHaveAccessibleDescription("Name is required");
    expect(screen.getByLabelText("Start line")).toHaveAccessibleDescription("End line must not precede start line");
    expect(screen.getByLabelText("File")).toHaveValue("src/a.ts");
    expect(name).toHaveFocus();
  });

  const fillAndSave = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText("Name"), "key-leak");
    await user.click(screen.getByLabelText("Diff"));
    await user.paste("+++ b/src/config.ts\n+x");
    await user.type(screen.getByLabelText("File"), "src/config.ts");
    await user.click(screen.getByRole("button", { name: "Save case" }));
  };

  it("S6/AC-59: 'Run on save' is off on open and a save without it starts no run", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    post.mockResolvedValue({ id: "c1" });
    renderWithProviders(<CaseEditor owner={{ kind: "agent", id: "a1" }} onSaved={onSaved} onCancel={() => {}} />, evalMessages);
    // Expected: off by default; saving posts only the case.
    expect(screen.getByRole("switch", { name: "Run on save" })).toHaveAttribute("aria-checked", "false");
    await fillAndSave(user);
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("S6/AC-59: with 'Run on save' on, a successful save starts a check of the saved case, then reports success", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    post.mockResolvedValue({ id: "c1" });
    renderWithProviders(<CaseEditor owner={{ kind: "agent", id: "a1" }} onSaved={onSaved} onCancel={() => {}} />, evalMessages);
    await user.click(screen.getByRole("switch", { name: "Run on save" }));
    await fillAndSave(user);
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/eval-cases/c1/check", {}));
    expect(onSaved).toHaveBeenCalled();
  });

  it("S6/AC-59: a failed save starts nothing", async () => {
    const user = userEvent.setup();
    post.mockRejectedValueOnce(new ApiError("Invalid case", 400, "bad_request", { fields: { name: "Name is required" } }));
    renderWithProviders(<CaseEditor owner={{ kind: "agent", id: "a1" }} onSaved={() => {}} onCancel={() => {}} />, evalMessages);
    await user.click(screen.getByRole("switch", { name: "Run on save" }));
    await user.click(screen.getByRole("button", { name: "Save case" }));
    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("S7/AC-3: a skill owner posts the case to /skills/:id/eval-cases", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    post.mockResolvedValue({ id: "c1" });
    renderWithProviders(<CaseEditor owner={{ kind: "skill", id: "s1" }} onSaved={onSaved} onCancel={() => {}} />, evalMessages);
    await fillAndSave(user);
    // Expected: the skill route, not the agent route.
    expect(post).toHaveBeenCalledWith(
      "/skills/s1/eval-cases",
      expect.objectContaining({ name: "key-leak", kind: "must_find", file: "src/config.ts" }),
    );
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
  });
});
