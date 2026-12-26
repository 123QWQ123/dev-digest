/* Route-level navigation: PR Brief → Files changed. The page, Overview and Files changed tabs are
   real; only the data hooks (@/lib/hooks/*), the app shell and next/navigation are stubbed. The
   next/navigation stub keeps the search params in a store that `replace` updates, like the router. */
import React from "react";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { PrDetail, SmartDiffResponse } from "@devdigest/shared";
import brief from "@/../messages/en/brief.json";
import prReview from "@/../messages/en/prReview.json";
import blast from "@/../messages/en/blast.json";
import common from "@/../messages/en/common.json";
import shell from "@/../messages/en/shell.json";
import multiAgent from "@/../messages/en/multiAgent.json";
import { makeBrief } from "./_components/OverviewTab/_components/PrBrief/test-utils";
import PRDetailPage from "./page";

const nav = vi.hoisted(() => {
  let params = new URLSearchParams("");
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  return {
    getParams: () => params,
    setParams: (q: string) => {
      params = new URLSearchParams(q);
      notify();
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    replace: vi.fn((url: string) => {
      params = new URLSearchParams(url.split("?")[1] ?? "");
      notify();
    }),
  };
});

const h = vi.hoisted(() => ({ smartDiff: undefined as unknown, briefData: null as unknown }));

vi.mock("next/navigation", async () => {
  const react = await import("react");
  return {
    useParams: () => ({ repoId: "r1", number: "7" }),
    useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
    useSearchParams: () => react.useSyncExternalStore(nav.subscribe, nav.getParams, nav.getParams),
  };
});
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/lib/repo-context", () => ({
  useActiveRepo: () => ({ activeRepo: { full_name: "o/r" } }),
  useRepoNotFound: () => false,
}));
vi.mock("@/lib/hooks/core", () => ({
  usePulls: () => ({ data: [{ id: "p1", number: 7, head_sha: "abcdef1234567" }], isLoading: false }),
  usePullDetail: () => ({ data: PR, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
}));
vi.mock("@/lib/hooks/reviews", () => ({
  usePrReviews: () => ({ data: [] }),
  useCancelRun: () => ({}),
  usePrActiveRuns: () => ({ data: [] }),
  usePrRuns: () => ({ data: [] }),
  useDeleteRun: () => ({ mutate: vi.fn() }),
  useRunStateInvalidation: () => ({ invalidateActiveRuns: vi.fn(), invalidateRunHistory: vi.fn(), invalidateReviewResults: vi.fn() }),
  useInvalidateOnRunsSettled: () => undefined,
  usePrComments: () => ({ data: [] }),
  useCreatePrComment: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useFindingAction: () => ({ isPending: false, mutate: vi.fn() }),
}));
vi.mock("@/lib/hooks/multi-agent", () => ({
  useStartMultiRun: () => ({ mutate: vi.fn(), isPending: false }),
  useLatestMultiRun: () => ({ data: null }),
}));
vi.mock("@/lib/hooks/agents", () => ({ useAgents: () => ({ data: [] }) }));
vi.mock("@/lib/hooks/smart-diff", () => ({ useSmartDiff: () => ({ data: h.smartDiff }) }));
vi.mock("@/lib/hooks/brief", () => ({
  usePrBrief: () => ({ data: h.briefData, isLoading: false, isError: false, refetch: vi.fn() }),
  useGenerateBrief: () => ({ generate: vi.fn(), isGenerating: false, error: null }),
}));
vi.mock("@/lib/hooks/intent", () => ({
  usePrIntent: () => ({
    data: { intent: "Why", in_scope: [], out_of_scope: [], sources: [], confidence: "high", provider: "p", model: "m", stale: false },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useDeriveIntent: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));
vi.mock("@/lib/hooks/blast", () => ({
  usePrBlast: () => ({
    data: {
      changed_symbols: [], downstream: [], summary: "", degraded: false, reason: null, indexed_sha: null,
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

const file = (path: string, patch: string | null = null) => ({ path, additions: 1, deletions: 0, patch });
const PR = {
  id: "p1",
  number: 7,
  title: "Rate limiting",
  author: "ann",
  branch: "feat",
  base: "main",
  head_sha: "abcdef1234567",
  additions: 3,
  deletions: 0,
  files_count: 3,
  status: "open",
  files: [
    file("src/core.ts", ["@@ -9,3 +10,3 @@", " ctx10", "+add11", " ctx12"].join("\n")),
    file("src/b.ts"),
    file("docs/readme.md"),
  ],
  commits: [],
} as unknown as PrDetail;

const sf = (path: string) => ({ path, additions: 1, deletions: 0, finding_lines: [] as number[] });
const SMART: SmartDiffResponse = {
  groups: [
    { role: "core", files: [sf("src/core.ts"), sf("src/b.ts")] },
    { role: "tests", files: [] },
    { role: "wiring", files: [] },
    { role: "docs", files: [sf("docs/readme.md")] },
    { role: "boilerplate", files: [] },
  ],
  split_suggestion: { too_big: false, total_lines: 3, proposed_splits: [] },
  round_review_ids: [],
};

function page() {
  return (
    <NextIntlClientProvider locale="en" messages={{ brief, prReview, blast, common, shell, multiAgent }}>
      <PRDetailPage />
    </NextIntlClientProvider>
  );
}
const card = (path: string) => screen.getByRole("group", { name: path });
const lastReplace = () => new URL(nav.replace.mock.calls.at(-1)![0] as string, "http://x");

beforeEach(() => {
  nav.replace.mockClear();
  nav.setParams("");
  h.smartDiff = SMART;
  h.briefData = makeBrief({
    review_focus: [
      { file: "src/core.ts", line: 11, reason: "start here" },
      { file: "docs/readme.md", line: null, reason: "docs changed" },
      { file: "src/caller.ts", line: 5, reason: "only in blast" },
    ],
  });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("PR Brief → Files changed (route level)", () => {
  it("AC-23 / AC-24 / AC-38: one replace with tab+file+line; the target card is opened, focused, line highlighted", async () => {
    const user = userEvent.setup();
    render(page());
    await user.click(screen.getByRole("button", { name: "src/core.ts:11 — start here" }));

    expect(nav.replace).toHaveBeenCalledTimes(1);
    const url = lastReplace();
    expect(url.pathname).toBe("/repos/r1/pulls/7");
    expect(Object.fromEntries(url.searchParams)).toEqual({ tab: "diff", file: "src/core.ts", line: "11" });

    expect(card("src/core.ts")).toHaveAttribute("aria-current", "location");
    expect(card("src/core.ts")).toHaveFocus();
    expect(screen.getByText("add11").closest("[aria-current]")).toHaveAttribute("aria-current", "location");
    // the brief itself is no longer shown (Files changed tab)
    expect(screen.queryByText("REVIEW FOCUS — READ THESE FIRST")).not.toBeInTheDocument();
  });

  it("AC-23: a file in the collapsed docs group opens its group", async () => {
    const user = userEvent.setup();
    render(page());
    await user.click(screen.getByRole("button", { name: "docs/readme.md — docs changed" }));
    expect(Object.fromEntries(lastReplace().searchParams)).toEqual({ tab: "diff", file: "docs/readme.md" });
    expect(within(screen.getByRole("region", { name: "Docs" })).getByText("docs/readme.md")).toBeInTheDocument();
    expect(card("docs/readme.md")).toHaveAttribute("aria-current", "location");
  });

  it("AC-38: Smart Diff data arriving after navigation keeps the highlight and focus (also in Original order)", async () => {
    const user = userEvent.setup();
    h.smartDiff = undefined; // flat list first
    const view = render(page());
    await user.click(screen.getByRole("button", { name: "src/core.ts:11 — start here" }));
    const flat = card("src/core.ts");
    expect(flat).toHaveFocus();

    h.smartDiff = SMART;
    await act(async () => view.rerender(page()));
    const grouped = card("src/core.ts");
    expect(grouped).not.toBe(flat); // remounted inside the Core group
    expect(grouped).toHaveFocus();
    expect(grouped).toHaveAttribute("aria-current", "location");
    cleanup();

    // Original order: the same target in the flat list
    nav.setParams("tab=diff&file=src%2Fb.ts&order=original");
    render(page());
    expect(card("src/b.ts")).toHaveAttribute("aria-current", "location");
    expect(card("src/b.ts")).toHaveFocus();
  });

  it("AC-39: activating another file card removes file and line together, in one replace", async () => {
    const user = userEvent.setup();
    render(page());
    await user.click(screen.getByRole("button", { name: "src/core.ts:11 — start here" }));
    nav.replace.mockClear();

    await user.click(within(card("src/b.ts")).getByText("src/b.ts"));
    expect(nav.replace).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(lastReplace().searchParams)).toEqual({ tab: "diff" });
    expect(card("src/core.ts")).not.toHaveAttribute("aria-current");
  });

  it("AC-23: a blast-only file stays on Overview with the not-in-diff note and changes no URL", async () => {
    const user = userEvent.setup();
    render(page());
    await user.click(screen.getByRole("button", { name: "src/caller.ts:5 — only in blast" }));
    expect(nav.replace).not.toHaveBeenCalled();
    expect(screen.getByText("File not in this PR's diff")).toBeInTheDocument();
    expect(screen.getByText("REVIEW FOCUS — READ THESE FIRST")).toBeInTheDocument();
  });
});
