import React from "react";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type {
  FindingRecord,
  PrFile,
  PrReviewComment,
  ReviewRecord,
  SmartDiffResponse,
} from "@devdigest/shared";
import prReview from "../../../../../../../../messages/en/prReview.json";
import shell from "../../../../../../../../messages/en/shell.json";
import { DiffTab } from "./DiffTab";

const h = vi.hoisted(() => ({
  comments: [] as unknown[],
  reviews: [] as unknown[],
  smartDiff: undefined as unknown,
  mutate: vi.fn(),
}));

vi.mock("@/lib/hooks/reviews", () => ({
  usePrComments: () => ({ data: h.comments }),
  useCreatePrComment: () => ({ isPending: false, mutateAsync: vi.fn() }),
  usePrReviews: () => ({ data: h.reviews }),
  useFindingAction: () => ({ isPending: false, mutate: h.mutate }),
}));
vi.mock("@/lib/hooks/smart-diff", () => ({ useSmartDiff: () => ({ data: h.smartDiff }) }));

afterEach(cleanup);

const file = (path: string, patch: string | null = null): PrFile => ({
  path,
  additions: 1,
  deletions: 0,
  patch,
});
// GitHub order: lock file first, then core, then a test.
const FILES = [
  file("pnpm-lock.yaml"),
  file("src/a.ts", ["@@ -9,3 +10,3 @@", " ctx10", "+add11", " ctx12"].join("\n")),
  file("src/a.test.ts"),
];
const sf = (path: string, finding_lines: number[] = []) => ({
  path,
  additions: 1,
  deletions: 0,
  finding_lines,
});
const SMART: SmartDiffResponse = {
  groups: [
    { role: "core", files: [sf("src/a.ts", [11])] },
    { role: "tests", files: [sf("src/a.test.ts")] },
    { role: "wiring", files: [] },
    { role: "docs", files: [] },
    { role: "boilerplate", files: [sf("pnpm-lock.yaml")] },
  ],
  split_suggestion: { too_big: false, total_lines: 3, proposed_splits: [] },
  round_review_ids: ["r1"],
};
const F1 = {
  id: "f1",
  review_id: "r1",
  severity: "CRITICAL",
  category: "bug",
  title: "Null deref",
  file: "src/a.ts",
  start_line: 11,
  end_line: 11,
  rationale: "Rationale one",
  suggestion: null,
  confidence: 0.9,
  accepted_at: null,
  dismissed_at: null,
} as FindingRecord;
const REVIEW = { id: "r1", agent_id: "A", kind: "review", findings: [F1] } as unknown as ReviewRecord;
const COMMENT = {
  id: 1,
  path: "src/a.ts",
  line: 12,
  original_line: 12,
  side: "RIGHT",
  body: "gh comment text",
  user: "octo",
  created_at: "2026-01-01T00:00:00Z",
  html_url: "https://x",
  in_reply_to_id: null,
  is_outdated: false,
} as PrReviewComment;

function renderTab(props: Partial<React.ComponentProps<typeof DiffTab>> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview, shell }}>
      <DiffTab prId="pr1" filesCount={3} files={FILES} {...props} />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  h.comments = [COMMENT];
  h.reviews = [REVIEW];
  h.smartDiff = SMART;
  h.mutate.mockClear();
});

describe("DiffTab", () => {
  it("groups by role by default, and Original order restores GitHub's flat list", async () => {
    const user = userEvent.setup();
    const onOrderChange = vi.fn();
    const { unmount } = renderTab({ onOrderChange });
    expect(screen.getAllByRole("region")).toHaveLength(5);
    expect(screen.getByText("Files changed · 3 files")).toBeInTheDocument();
    expect(screen.getByText("3 files · +3 −0")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Smart order" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Original order" }));
    expect(onOrderChange).toHaveBeenCalledWith("original");
    unmount();

    // boilerplate is collapsed in smart order, so the lock file only shows in the flat list
    renderTab({ order: "original" });
    expect(screen.queryAllByRole("region")).toHaveLength(0);
    expect(screen.getAllByText(/\.(ts|yaml)$/).map((e) => e.textContent)).toEqual([
      "pnpm-lock.yaml",
      "src/a.ts",
      "src/a.test.ts",
    ]);
  });

  it("one toggle (default shown) hides GitHub threads and finding cards, keeping the line label", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.getByText("gh comment text")).toBeInTheDocument();
    expect(screen.getByText("Null deref")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hide comments (2)" }));
    expect(screen.queryByText("gh comment text")).not.toBeInTheDocument();
    expect(screen.queryByText("Null deref")).not.toBeInTheDocument();
    expect(screen.getByText("blocker")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show comments (2)" })).toBeInTheDocument();
  });

  it("shows ● counters after a review ran and sends Accept with the PR id", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(within(screen.getByRole("region", { name: "Core" })).getByText("● 1")).toBeInTheDocument();
    expect(screen.queryByText("Review not run yet")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /accept/i }));
    expect(h.mutate).toHaveBeenCalledWith({ findingId: "f1", action: "accept", prId: "pr1" });
  });

  it("before any review shows the caption instead of counters", () => {
    h.reviews = [];
    h.smartDiff = { ...SMART, round_review_ids: [] };
    renderTab();
    expect(screen.getByText("Review not run yet")).toBeInTheDocument();
    expect(screen.queryByText(/^●/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("region")).toHaveLength(5);
  });

  it("shows cards only for the server-chosen round and links them to GitHub", () => {
    const OLD = { ...F1, id: "f-old", title: "Stale rerun finding" } as FindingRecord;
    h.reviews = [REVIEW, { id: "r0", agent_id: "A", kind: "review", findings: [OLD] }];
    renderTab({ repoFullName: "acme/api", headSha: "abc123" });
    expect(screen.getByText("Null deref")).toBeInTheDocument();
    expect(screen.queryByText("Stale rerun finding")).not.toBeInTheDocument();
    const link = screen.getByRole("link", { name: /src\/a\.ts:11/ });
    expect(link.getAttribute("href")).toContain("github.com/acme/api/blob/abc123/src/a.ts");
  });

  it("falls back to the flat list while the smart diff is loading or stale", () => {
    h.smartDiff = undefined;
    const { unmount } = renderTab();
    expect(screen.queryAllByRole("region")).toHaveLength(0);
    expect(screen.getByText("pnpm-lock.yaml")).toBeInTheDocument();
    unmount();

    h.smartDiff = { ...SMART, groups: SMART.groups.slice(0, 2) }; // lock file missing → stale
    renderTab();
    expect(screen.queryAllByRole("region")).toHaveLength(0);
  });

  it("AC-39: a toolbar control dismisses the target; AC-23: the target file's card is opened in Original order too", async () => {
    const user = userEvent.setup();
    Element.prototype.scrollIntoView = vi.fn();
    const onTargetDismiss = vi.fn();
    renderTab({ order: "original", target: { file: "src/a.ts", line: 11 }, onTargetDismiss });
    expect(screen.getByRole("group", { name: "src/a.ts" })).toHaveAttribute("aria-current", "location");
    expect(onTargetDismiss).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Hide comments (2)" }));
    expect(onTargetDismiss).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Smart order" }));
    expect(onTargetDismiss).toHaveBeenCalledTimes(2);
  });
});
