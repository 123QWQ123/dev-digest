import { describe, it, expect, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import evalMessages from "../../../../../../../../../../messages/en/eval.json";
import { evalRun, renderWithProviders as renderBase } from "@/components/evals/test-utils";
import type { ReactElement } from "react";
import { MetricCards } from "./MetricCards";

const renderWithProviders = (ui: ReactElement) => renderBase(ui, evalMessages);

afterEach(cleanup);

describe("MetricCards", () => {
  it("AC-28: shows the latest done run with signed deltas, and dashes when there is none", () => {
    const view = renderWithProviders(
      <MetricCards latest={evalRun()} deltas={{ recall: 0.05, precision: -0.1, grounding_pass_rate: 0 }} />,
    );
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("3/4")).toBeInTheDocument();
    expect(screen.getByText("+5 pts")).toBeInTheDocument();
    expect(screen.getByText("−10 pts")).toBeInTheDocument();
    expect(screen.getByText("±0 pts")).toBeInTheDocument();
    view.unmount();

    renderWithProviders(<MetricCards latest={null} deltas={null} />);
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(4);
  });
});
