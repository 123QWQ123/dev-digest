import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { RunTrace } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/runs.json"; // apps/web/messages/en/runs.json

// Mock the trace hooks so the drawer renders without a query client / SSE.
const DROPPED_FINDING = {
  id: "f-out",
  severity: "WARNING" as const,
  category: "style" as const,
  title: "Rename helper",
  file: "src/old.ts",
  start_line: 4,
  end_line: 4,
  rationale: "r",
  confidence: 0.4,
  scope: "out" as const,
};

const TRACE: RunTrace = {
  config: { agent: "Security", version: "1", provider: "openai", model: "gpt-4.1", pr: 482, source: "local" },
  stats: { duration_ms: 8200, tokens_in: 12000, tokens_out: 1500, findings: 2, grounding: "2/2 passed" },
  prompt_assembly: { system: "You are a reviewer.", skills: "### skill", memory: null, specs: null, user: "Review PR #482" },
  tool_calls: [{ tool: "review_file", args: "src/config.ts", meta: "single-pass", ms: 1200 }],
  raw_output: '{"verdict":"request_changes"}',
  memory_pulled: [{ pr: 471, text: "rate-limit public endpoints" }],
  specs_read: [],
  intent: {
    derived_at: "2026-12-03T00:00:00Z",
    head_sha: "sha1",
    provider: "openrouter",
    model: "deepseek/deepseek-v4-flash",
    confidence: "high",
    sources: [
      { kind: "description", ref: null, status: "used" },
      { kind: "plan", ref: "docs/plans/x.md", status: "unresolved" },
    ],
    cache: "hit",
  },
  dropped: [
    { finding: DROPPED_FINDING, reason: "out_of_scope" },
    { finding: { ...DROPPED_FINDING, id: "f-ground", title: "Phantom" }, reason: "line not in diff" },
  ],
  log: [
    { t: "00.10", kind: "info", msg: "Starting review with agent Security" },
    { t: "00.90", kind: "result", msg: "Citation grounding: 2/2 passed" },
  ],
};

vi.mock("@/lib/hooks/trace", () => ({
  useRunTrace: () => ({ data: TRACE, isLoading: false }),
}));
vi.mock("@/lib/hooks/reviews", () => ({
  useRunEvents: () => ({ events: [], running: false }),
}));

import RunTraceDrawer from "./RunTraceDrawer";

afterEach(cleanup);

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ runs: messages }}>
      <div data-theme="dark">{ui}</div>
    </NextIntlClientProvider>,
  );
}

describe("A5 Run Trace drawer (smoke)", () => {
  it("renders the trace tabs and stats", () => {
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    expect(screen.getByText("Configuration")).toBeInTheDocument();
    expect(screen.getByText("Stats")).toBeInTheDocument();
    expect(screen.getByText("2/2 passed")).toBeInTheDocument();
    // M1: the fixture predates cost_usd → the COST tile reads "—", not "$0.00".
    expect(screen.getByText("COST").nextElementSibling).toHaveTextContent("—");
    expect(screen.getByText("Tool calls")).toBeInTheDocument();
  });

  it("switches to the live log tab", () => {
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    fireEvent.click(screen.getByText("log"));
    // LiveLogStream renders its filter input
    expect(screen.getByPlaceholderText("Filter log…")).toBeInTheDocument();
  });

  it("shows the Intent section with sources and only the out-of-scope drops", () => {
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    expect(screen.getByText("Intent")).toBeInTheDocument();
    expect(screen.getByText(/openrouter · deepseek\/deepseek-v4-flash/)).toBeInTheDocument();
    expect(screen.getByText("reused (same PR head)")).toBeInTheDocument();
    expect(screen.getByText("high")).toBeInTheDocument(); // confidence via messages, not the raw enum
    expect(screen.getByText(/plan docs\/plans\/x\.md · unresolved/)).toBeInTheDocument();
    expect(screen.getByText("Rename helper")).toBeInTheDocument();
    // grounding drops are not "out of scope"
    expect(screen.queryByText("Phantom")).not.toBeInTheDocument();
  });
});
