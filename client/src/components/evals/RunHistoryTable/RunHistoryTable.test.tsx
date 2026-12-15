import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { EvalRunSummary } from "@devdigest/shared";
import messages from "../../../../messages/en/eval.json";
import { RunHistoryTable } from "./RunHistoryTable";

afterEach(cleanup);

const run = (over: Partial<EvalRunSummary>): EvalRunSummary => ({
  id: "r",
  owner_kind: "agent",
  agent_id: "a1",
  agent_name: "Reviewer",
  skill_id: null,
  skill_name: null,
  skill_version: null,
  host_agent_id: null,
  host_agent_name: null,
  host_agent_version: null,
  status: "done",
  error: null,
  trials: 1,
  agent_version: 3,
  model: "gpt-4.1",
  provider: "openai",
  dataset_version: 2,
  dataset_hash: "h",
  metrics: {
    recall: 0.8,
    precision: 0.5,
    grounding_pass_rate: 1,
    traces_passed: 3,
    traces_total: 4,
    unlabeled: 2.5,
    invalid_citations: 0,
  },
  cost_usd: 0.0123,
  started_at: "2026-12-10T10:00:00Z",
  finished_at: "2026-12-10T10:05:00Z",
  ...over,
});

describe("RunHistoryTable", () => {
  it("AC-24/31: every column, newest first, unlabeled counter, failed reason, n/a as a dash", () => {
    render(
      <NextIntlClientProvider locale="en" messages={{ eval: messages }}>
        <RunHistoryTable
          runs={[
            run({ id: "old", started_at: "2026-12-01T10:00:00Z", model: "old-model" }),
            run({ id: "new", started_at: "2026-12-12T10:00:00Z", model: "new-model" }),
            run({
              id: "bad",
              started_at: "2026-12-11T10:00:00Z",
              model: "bad-model",
              status: "failed",
              error: "Provider unavailable",
              metrics: null,
              cost_usd: null,
            }),
          ]}
        />
      </NextIntlClientProvider>,
    );
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual([
      "Date", "Prompt", "Model", "Dataset", "Recall", "Precision", "Citation", "Traces passed", "Unlabeled", "Trials", "Cost", "Status",
    ]);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getAllByRole("cell")[2]!.textContent)).toEqual(["new-model", "bad-model", "old-model"]);

    const cells = within(rows[0]!).getAllByRole("cell").map((c) => c.textContent);
    expect(cells.slice(1)).toEqual(["v3", "new-model", "v2", "80%", "50%", "100%", "3/4", "2.5", "1", "$0.012", "Done"]);

    const failed = within(rows[1]!).getAllByRole("cell").map((c) => c.textContent);
    expect(failed.slice(4, 10)).toEqual(["—", "—", "—", "—", "—", "1"]);
    expect(failed[11]).toBe("FailedProvider unavailable");
  });

  it("AC-37: Compare is enabled only with exactly two runs selected", async () => {
    const user = userEvent.setup();
    const onCompare = vi.fn();
    const runs = [
      run({ id: "r1", started_at: "2026-12-10T10:00:00Z" }),
      run({ id: "r2", started_at: "2026-12-11T10:00:00Z" }),
      run({ id: "r3", started_at: "2026-12-12T10:00:00Z" }),
    ];
    render(
      <NextIntlClientProvider locale="en" messages={{ eval: messages }}>
        <RunHistoryTable runs={runs} onCompare={onCompare} />
      </NextIntlClientProvider>,
    );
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

  it("S7/AC-15: skill variant shows skill version and host (name · v), no prompt / unlabeled columns", () => {
    render(
      <NextIntlClientProvider locale="en" messages={{ eval: messages }}>
        <RunHistoryTable
          variant="skill"
          runs={[
            run({
              id: "r1",
              owner_kind: "skill",
              agent_id: null,
              skill_id: "s1",
              skill_version: 4,
              host_agent_name: "Reviewer",
              host_agent_version: 7,
            }),
          ]}
        />
      </NextIntlClientProvider>,
    );
    const names = screen.getAllByRole("columnheader").map((h) => h.textContent);
    // Expected: date, skill version, host, model, dataset, recall, precision, citation, traces, trials, cost, status.
    expect(names).toEqual([
      "Date",
      "Skill version",
      "Host agent",
      "Model",
      "Dataset",
      "Recall",
      "Precision",
      "Citation",
      "Traces passed",
      "Trials",
      "Cost",
      "Status",
    ]);
    const row = within(screen.getAllByRole("row")[1]!);
    expect(row.getByText("v4")).toBeInTheDocument();
    expect(row.getByText("Reviewer · v7")).toBeInTheDocument();
  });
});
