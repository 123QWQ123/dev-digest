import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalCompare } from "@devdigest/shared";
import evalMessages from "../../../../messages/en/eval.json";
import { evalRun, renderWithProviders } from "@/components/evals/test-utils";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { CompareDialog } from "./CompareDialog";
import { RunHistoryTable } from "@/components/evals/RunHistoryTable";

const compare = (over: Partial<EvalCompare> = {}): EvalCompare => ({
  a: { ...evalRun({ id: "a" }), case_results: [], config: null } as never,
  b: {
    ...evalRun({ id: "b", metrics: { recall: 0.9, precision: 0.5, grounding_pass_rate: 1, traces_passed: 4, traces_total: 4, unlabeled: 0, invalid_citations: 0 } }),
    case_results: [],
    config: null,
  } as never,
  deltas: { recall: 0.1, precision: 0, grounding_pass_rate: null },
  prompt_a: "keep\nold line",
  prompt_b: "keep\nnew line",
  dataset_warning: null,
  promotable: true,
  promote_hint: null,
  ...over,
});

describe("CompareDialog", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });
  afterEach(cleanup);

  it("AC-37: Compare is enabled only with exactly two runs selected", async () => {
    const user = userEvent.setup();
    const onCompare = vi.fn();
    const runs = [
      evalRun({ id: "r1", started_at: "2026-12-10T10:00:00Z" }),
      evalRun({ id: "r2", started_at: "2026-12-11T10:00:00Z" }),
      evalRun({ id: "r3", started_at: "2026-12-12T10:00:00Z" }),
    ];
    renderWithProviders(<RunHistoryTable runs={runs} onCompare={onCompare} />, evalMessages);
    const button = screen.getByRole("button", { name: "Compare" });
    expect(button).toBeDisabled();
    const boxes = screen.getAllByRole("checkbox");
    await user.click(boxes[0]!);
    expect(button).toBeDisabled();
    await user.click(boxes[1]!);
    expect(button).toBeEnabled();
    await user.click(boxes[2]!);
    expect(button).toBeDisabled();
    await user.click(boxes[2]!);
    await user.click(button);
    // rows are newest first: boxes[0]=r3, boxes[1]=r2 → older r2, newer r3
    expect(onCompare).toHaveBeenCalledWith("r2", "r3");
  });

  it("AC-37/38: shows deltas and prompt diff, Promote applies the newer run", async () => {
    const user = userEvent.setup();
    get.mockResolvedValue(compare());
    post.mockResolvedValue({ version: 4 });
    renderWithProviders(<CompareDialog olderId="a" newerId="b" onClose={() => {}} />, evalMessages);
    expect(await screen.findByText("+10 pts")).toBeInTheDocument();
    expect(screen.getByText(/old line/)).toBeInTheDocument();
    expect(screen.getByText(/new line/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Promote newer run" }));
    expect(post).toHaveBeenCalledWith("/eval-runs/b/promote");
    expect(await screen.findByText("Promoted: the agent is now at version v4.")).toBeInTheDocument();
  });

  it("AC-39: not promotable → Promote disabled with the server hint", async () => {
    get.mockResolvedValue(compare({ promotable: false, promote_hint: "config equals the current one" }));
    renderWithProviders(<CompareDialog olderId="a" newerId="b" onClose={() => {}} />, evalMessages);
    expect(await screen.findByText("Not promotable: config equals the current one")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Promote newer run" })).toBeDisabled();
  });

  it("AC-35: dataset warning text; Esc closes", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    get.mockResolvedValue(compare({ dataset_warning: { a: 1, b: 2 } }));
    renderWithProviders(<CompareDialog olderId="a" newerId="b" onClose={onClose} />, evalMessages);
    expect(await screen.findByRole("note")).toHaveTextContent("Runs use different eval sets (v1 vs v2) — metrics are not directly comparable.");
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
