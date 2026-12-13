import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { EvalRunSummary } from "@devdigest/shared";
import messages from "../../../../messages/en/eval.json";
import { RunHistoryTable } from "./RunHistoryTable";

afterEach(cleanup);

const run = (over: Partial<EvalRunSummary>): EvalRunSummary => ({
  id: "r",
  agent_id: "a1",
  agent_name: "Reviewer",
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
});
