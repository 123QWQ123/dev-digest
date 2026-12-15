import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/lib/api-error";
import evalMessages from "../../../../../../../../messages/en/eval.json";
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
    renderWithProviders(<CaseEditor agentId="a1" onSaved={onSaved} onCancel={() => {}} />, evalMessages);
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
    renderWithProviders(<CaseEditor agentId="a1" onSaved={() => {}} onCancel={() => {}} />, evalMessages);
    await user.type(screen.getByLabelText("File"), "src/a.ts");
    await user.click(screen.getByRole("button", { name: "Save case" }));
    const name = screen.getByLabelText("Name");
    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(name).toHaveAccessibleDescription("Name is required");
    expect(screen.getByLabelText("Start line")).toHaveAccessibleDescription("End line must not precede start line");
    expect(screen.getByLabelText("File")).toHaveValue("src/a.ts");
    expect(name).toHaveFocus();
  });
});
