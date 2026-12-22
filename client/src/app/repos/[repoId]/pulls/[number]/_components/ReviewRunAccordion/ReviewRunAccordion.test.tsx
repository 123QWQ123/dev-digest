/** ReviewRunAccordion — run cost and the "trace" button in the card header. */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReviewRecord } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/prReview.json";
import common from "../../../../../../../../messages/en/common.json";
import { ReviewRunAccordion } from "./ReviewRunAccordion";

afterEach(cleanup);

const REVIEW: ReviewRecord = {
  id: "rev1",
  pr_id: "p1",
  agent_id: "a1",
  run_id: "run1",
  agent_name: "Security Reviewer",
  kind: "review",
  verdict: "approve",
  summary: "Looks safe.",
  score: 90,
  model: "m",
  out_of_scope_dropped: 0,
  created_at: "2026-12-10T10:00:00.000Z",
  findings: [],
};

function renderCard(props: Partial<React.ComponentProps<typeof ReviewRunAccordion>> = {}) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={{ prReview: messages, common }}>
        <ReviewRunAccordion review={REVIEW} prId="p1" {...props} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("ReviewRunAccordion header", () => {
  it("shows the run cost, and a dash when the cost is unknown", () => {
    const { unmount } = renderCard({ costUsd: 0.0013 });
    // A known cost is formatted like in the timeline.
    expect(screen.getByText("$0.0013")).toBeInTheDocument();
    unmount();
    renderCard({ costUsd: null });
    // Unknown cost is never shown as $0.00.
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("opens the trace by mouse and keyboard without toggling the card", async () => {
    const user = userEvent.setup();
    const onOpenTrace = vi.fn();
    renderCard({ onOpenTrace });
    const trace = screen.getByRole("button", { name: "trace" });
    await user.click(trace);
    trace.focus();
    await user.keyboard("{Enter}");
    // Both activations open the trace of this card's run.
    expect(onOpenTrace.mock.calls).toEqual([["run1"], ["run1"]]);
    // The collapsed card stays collapsed.
    expect(screen.queryByText("Looks safe.")).not.toBeInTheDocument();
  });

  it("has no trace button when the review has no run", () => {
    renderCard({ review: { ...REVIEW, run_id: null }, onOpenTrace: vi.fn() });
    // Without a run there is no trace to open.
    expect(screen.queryByRole("button", { name: "trace" })).not.toBeInTheDocument();
  });
});
