import { describe, it, expect, afterEach } from "vitest";
import { screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EvalTrendPoint } from "@devdigest/shared";
import evalMessages from "../../../../../../messages/en/eval.json";
import { renderWithProviders } from "@/components/evals/test-utils";
import { TrendChart } from "./TrendChart";

const point = (over: Partial<EvalTrendPoint> = {}): EvalTrendPoint => ({
  run_id: "r1",
  started_at: "2026-12-10T10:00:00Z",
  recall: 0.8,
  precision: 0.5,
  grounding_pass_rate: 1,
  model: "gpt-4.1",
  agent_version: 3,
  dataset_version: 2,
  cost_usd: 0.01,
  trials: 3,
  ...over,
});

describe("TrendChart", () => {
  afterEach(cleanup);

  it("AC-33: chart with a text table alternative listing every run", () => {
    renderWithProviders(
      <TrendChart trend={[point(), point({ run_id: "r2", started_at: "2026-12-11T10:00:00Z", recall: 0.9 })]} warning={null} />,
      evalMessages,
    );
    expect(screen.getByRole("img", { name: /Line chart of recall/ })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: /Eval metrics per finished run/ });
    expect(within(table).getAllByRole("row")).toHaveLength(3); // header + 2 runs
    expect(within(table).getByText("90%")).toBeInTheDocument();
  });

  it("names each line in a visible legend", () => {
    renderWithProviders(<TrendChart trend={[point()]} warning={null} />, evalMessages);
    const items = within(screen.getByRole("list", { name: "Chart legend" })).getAllByRole("listitem");
    // One entry per line, in the order of the metrics.
    expect(items.map((el) => el.textContent)).toEqual(["Recall", "Precision", "Citation"]);
  });

  it("AC-34: focusing a run shows model, prompt version, dataset version, cost and trials", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TrendChart trend={[point()]} warning={null} />, evalMessages);
    await user.tab();
    const panel = screen.getByRole("status", { name: "Run details" });
    expect(panel).toHaveTextContent("gpt-4.1");
    expect(panel).toHaveTextContent("v3");
    expect(panel).toHaveTextContent("v2");
    expect(panel).toHaveTextContent("$0.01");
    // Each value is paired with its own term: Trials reads 3.
    const terms = within(panel).getAllByRole("term").map((el) => el.textContent);
    expect(within(panel).getAllByRole("definition")[terms.indexOf("Trials")]).toHaveTextContent("3");
  });

  it("AC-35: mixed dataset versions show the warning text", () => {
    renderWithProviders(<TrendChart trend={[point()]} warning={{ a: 1, b: 2 }} />, evalMessages);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Runs use different eval sets (v1 vs v2) — metrics are not directly comparable.",
    );
  });
});
