import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BriefBanner } from "./BriefBanner";
import { makeBrief, makeFinding, makeReview, renderWithBrief } from "../../test-utils";

afterEach(cleanup);

const FINDINGS = [
  ...[1, 2].map((n) => makeFinding({ id: `c${n}`, severity: "CRITICAL" })),
  ...[1, 2, 3, 4].map((n) => makeFinding({ id: `w${n}`, severity: "WARNING" })),
];

function banner(over: Partial<React.ComponentProps<typeof BriefBanner>> = {}) {
  return renderWithBrief(
    <BriefBanner
      brief={makeBrief()}
      review={makeReview({ findings: FINDINGS })}
      currentHeadSha="abcdef1234567"
      generating={false}
      onRegenerate={() => {}}
      {...over}
    />,
  );
}

describe("BriefBanner", () => {
  it("AC-28: shows verdict, chip, keyboard-reachable source tooltip and score from the newest review", async () => {
    const user = userEvent.setup();
    banner();
    expect(screen.getByText("Request changes")).toBeInTheDocument();
    expect(screen.getByText("6 findings · 2 blockers")).toBeInTheDocument();
    expect(screen.getByText("61")).toBeInTheDocument();
    expect(screen.getByText("PR SCORE")).toBeInTheDocument();
    expect(screen.getByText("Adds rate limiting to public endpoints.")).toBeInTheDocument();

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.tab(); // the info icon is the first focusable element
    expect(screen.getByRole("tooltip")).toHaveTextContent("From the newest review by Security Reviewer");
  });

  it("AC-28: without a review only the summary is shown", () => {
    banner({ review: null });
    expect(screen.getByText("Adds rate limiting to public endpoints.")).toBeInTheDocument();
    expect(screen.queryByText("PR SCORE")).not.toBeInTheDocument();
    expect(screen.queryByText(/findings/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Where the verdict comes from" })).not.toBeInTheDocument();
  });

  it("AC-36: shows cost and compact tokens, and a dash when the cost is unknown", () => {
    const { unmount } = banner();
    expect(screen.getByText("$0.014 8.2K→1.3K")).toBeInTheDocument();
    unmount();
    banner({ brief: makeBrief({ cost_usd: null }) });
    expect(screen.getByText("— 8.2K→1.3K")).toBeInTheDocument();
  });

  it("AC-42: a stale intent is noted", () => {
    const { unmount } = banner();
    expect(screen.queryByText("Intent was derived for an older commit.")).not.toBeInTheDocument();
    unmount();
    banner({ brief: makeBrief({ intent_stale: true }) });
    expect(screen.getByText("Intent was derived for an older commit.")).toBeInTheDocument();
  });

  it("AC-15: a brief for an older head shows the stale marker and Regenerate, and starts no call by itself", async () => {
    const user = userEvent.setup();
    const onRegenerate = vi.fn();
    banner({ currentHeadSha: "fffffff9999999", onRegenerate });
    expect(screen.getByText("Generated for abcdef1 — PR has new commits")).toBeInTheDocument();
    expect(onRegenerate).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("AC-15: no stale marker when the SHAs match; AC-18: Regenerate is disabled while generating", () => {
    banner({ generating: true });
    expect(screen.queryByText(/PR has new commits/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeDisabled();
  });
});
