import React from "react";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BriefRisk, PrBriefRecord } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import { OverviewTab } from "./OverviewTab";
import { makeBrief, makeFinding, makeReview, renderWithBrief } from "./_components/PrBrief/test-utils";

/* Hook boundary mocks: the PR Brief, Intent and Blast data hooks. Components are real. */
const h = vi.hoisted(() => ({
  query: { data: null, isLoading: false, isError: false, refetch: vi.fn() } as {
    data: unknown;
    isLoading: boolean;
    isError: boolean;
    refetch: ReturnType<typeof vi.fn>;
  },
  gen: { generate: vi.fn(), isGenerating: false, error: null as Error | null },
}));

vi.mock("@/lib/hooks/brief", () => ({
  usePrBrief: () => h.query,
  useGenerateBrief: () => h.gen,
}));
vi.mock("@/lib/hooks/intent", () => ({
  usePrIntent: () => ({
    data: { intent: "Add rate limiting", in_scope: ["middleware"], out_of_scope: ["auth"], sources: [], confidence: "high", provider: "p", model: "m", stale: false },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useDeriveIntent: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));
vi.mock("@/lib/hooks/blast", () => ({
  usePrBlast: () => ({
    data: {
      changed_symbols: [],
      downstream: [],
      summary: "",
      degraded: false,
      reason: null,
      indexed_sha: null,
      stats: { symbols: 0, callers: 0, endpoints: 0, crons: 0, files: 0 },
      limits: { max_callers_per_symbol: 10, depth: 1 },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  usePrHistory: () => ({ data: undefined, isLoading: false, isError: false }),
  useBlastResync: () => ({ phase: "idle", start: vi.fn() }),
}));

afterEach(cleanup);
beforeEach(() => {
  h.query = { data: null, isLoading: false, isError: false, refetch: vi.fn() };
  h.gen = { generate: vi.fn(), isGenerating: false, error: null };
});

const RISK: BriefRisk = {
  kind: "security",
  title: "Auth surface touched",
  explanation: "why",
  severity: "high",
  file_refs: ["src/a.ts:12-18"],
  refs: [{ file: "src/a.ts", start_line: 12, end_line: 18 }],
};

function renderTab(over: Partial<React.ComponentProps<typeof OverviewTab>> = {}) {
  return renderWithBrief(
    <OverviewTab
      prId="p1"
      repoId="r1"
      repoFullName="o/r"
      headSha="abcdef1234567"
      currentHeadSha="abcdef1234567"
      newestReview={null}
      changedFiles={new Set(["src/a.ts"])}
      onOpenFile={vi.fn()}
      {...over}
    />,
  );
}
const loaded = (over: Partial<PrBriefRecord> = {}) => {
  h.query = { data: makeBrief({ risks: { risks: [RISK] }, review_focus: [{ file: "src/a.ts", line: 12, reason: "start" }], ...over }), isLoading: false, isError: false, refetch: vi.fn() };
};

describe("OverviewTab — PR Brief section", () => {
  it("AC-14: a stored brief is shown on open without a POST", () => {
    loaded();
    renderTab();
    expect(screen.getByText("Adds rate limiting to public endpoints.")).toBeInTheDocument();
    expect(h.gen.generate).not.toHaveBeenCalled();
  });

  it("AC-17: no stored brief → PR BRIEF header, texts and Generate button, then the Intent and Blast cards", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.getByText("PR BRIEF")).toBeInTheDocument();
    expect(screen.getByText("No brief yet.")).toBeInTheDocument();
    expect(screen.getByText("Generate a brief to see the risks and where to start reading.")).toBeInTheDocument();
    expect(screen.getByText("Intent")).toBeInTheDocument();
    expect(screen.getByText("Blast radius")).toBeInTheDocument();
    expect(screen.queryByText("RISK AREAS")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Generate brief" }));
    expect(h.gen.generate).toHaveBeenCalledTimes(1);
  });

  it("AC-49: GET loading → skeleton and no Generate; GET error → alert + Retry, no Generate; a cached brief stays", async () => {
    const user = userEvent.setup();
    h.query = { data: undefined, isLoading: true, isError: false, refetch: vi.fn() };
    const { unmount } = renderTab();
    expect(screen.getByTestId("brief-skeleton")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Generate brief" })).not.toBeInTheDocument();
    unmount();

    h.query = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() };
    const failed = renderTab();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't generate the brief. Try again.");
    expect(screen.queryByRole("button", { name: "Generate brief" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(h.query.refetch).toHaveBeenCalledTimes(1);
    failed.unmount();

    loaded();
    h.query.isError = true;
    renderTab();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Adds rate limiting to public endpoints.")).toBeInTheDocument();
  });

  it("AC-19: banner, then Intent (+ Risk areas) and Blast radius, then Review focus — in that order", () => {
    loaded();
    renderTab();
    const banner = screen.getByText("Adds rate limiting to public endpoints.");
    const intent = screen.getByText("Intent");
    const risks = screen.getByText("RISK AREAS");
    const blast = screen.getByText("Blast radius");
    const focus = screen.getByText("REVIEW FOCUS — READ THESE FIRST");
    const before = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(banner, intent)).toBe(true);
    expect(before(intent, risks)).toBe(true);
    expect(before(risks, blast)).toBe(true); // Risk areas sit inside the Intent card, left of Blast
    expect(before(blast, focus)).toBe(true);
    // Risk areas live in the Intent card, not in the Blast card
    const intentCard = intent.closest("section")!;
    expect(within(intentCard).getByText("RISK AREAS")).toBeInTheDocument();
    expect(within(blast.closest("section")!).queryByText("RISK AREAS")).not.toBeInTheDocument();
  });

  it("AC-20: missing inputs are noted inside the live cards; the cards and Risk areas stay", () => {
    loaded({ missing_inputs: ["intent", "blast"] });
    renderTab();
    const intentCard = screen.getByText("Intent").closest("section")!;
    const blastCard = screen.getByText("Blast radius").closest("section")!;
    expect(within(intentCard).getByText("Intent not available")).toBeInTheDocument();
    expect(within(intentCard).getByText("RISK AREAS")).toBeInTheDocument();
    expect(within(intentCard).getByText("Add rate limiting")).toBeInTheDocument(); // card is live
    expect(within(blastCard).getByText("Blast radius not available")).toBeInTheDocument();
  });

  it("AC-18: generating → control disabled + loading and a polite status announcement", () => {
    loaded();
    h.gen.isGenerating = true;
    renderTab();
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeDisabled();
    expect(screen.getAllByRole("status").map((e) => e.textContent)).toContain("Generating brief…");
  });

  it("AC-31: generating with no brief → skeleton and a disabled Generate control", () => {
    h.gen.isGenerating = true;
    renderTab();
    expect(screen.getByTestId("brief-skeleton")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Generate brief" })).toBeDisabled();
    expect(screen.getAllByRole("status").map((e) => e.textContent)).toContain("Generating brief…");
  });

  it("AC-25: Regenerate requests a new brief", async () => {
    const user = userEvent.setup();
    loaded();
    renderTab({ newestReview: makeReview({ findings: [makeFinding()] }) });
    await user.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(h.gen.generate).toHaveBeenCalledTimes(1);
  });

  it("AC-26: a failed generation keeps the brief, shows an alert with Retry; a missing key links to Settings", async () => {
    const user = userEvent.setup();
    loaded();
    h.gen.error = new ApiError("boom", 502, "brief_generation_failed");
    const { unmount } = renderTab();
    expect(screen.getByText("Adds rate limiting to public endpoints.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't generate the brief. Try again.");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(h.gen.generate).toHaveBeenCalledTimes(1);
    unmount();

    h.gen.error = new ApiError("no key", 422, "llm_key_missing");
    renderTab();
    expect(screen.getByRole("alert")).toHaveTextContent("No API key is configured for the brief model.");
    expect(screen.getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/settings/api-keys");
  });
});
