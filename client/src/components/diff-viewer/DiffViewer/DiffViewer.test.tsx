import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord, PrFile, PrReviewComment } from "@devdigest/shared";
import prReview from "../../../../messages/en/prReview.json";
import shell from "../../../../messages/en/shell.json";
import { DiffViewer } from "./DiffViewer";
import type { DiffFindingsApi } from "../findings";
import type { AlignedGroup } from "../smart-diff";
import type { DiffCommentApi } from "../comments";

afterEach(cleanup);

const A_PATCH = ["@@ -9,3 +10,3 @@", " ctx10", "+add11", " ctx12"].join("\n");
const file = (path: string, patch: string | null = null): PrFile => ({
  path,
  additions: 1,
  deletions: 0,
  patch,
});
const aTs = file("src/a.ts", A_PATCH);
const bTs = file("src/b.ts");
const aTest = file("src/a.test.ts");
const docs = file("docs/a.md");
const lock = file("pnpm-lock.yaml");
const FILES = [aTs, bTs, aTest, docs, lock];
const GROUPS: AlignedGroup[] = [
  { role: "core", files: [aTs, bTs] },
  { role: "tests", files: [aTest] },
  { role: "wiring", files: [] },
  { role: "docs", files: [docs] },
  { role: "boilerplate", files: [lock] },
];

const finding = (id: string, over: Partial<FindingRecord>): FindingRecord =>
  ({
    id,
    review_id: "r1",
    severity: "CRITICAL",
    category: "bug",
    title: `title-${id}`,
    file: "src/a.ts",
    start_line: 11,
    end_line: 11,
    rationale: `rationale-${id}`,
    suggestion: null,
    confidence: 0.9,
    accepted_at: null,
    dismissed_at: null,
    ...over,
  }) as FindingRecord;

const F1 = finding("f1", { title: "Null deref", rationale: "Rationale one" });
const F2 = finding("f2", { severity: "WARNING", start_line: 99, title: "Off screen finding" });
const F3 = finding("f3", { severity: "SUGGESTION", file: "src/b.ts", start_line: 5 });

function api(over: Partial<DiffFindingsApi> = {}): DiffFindingsApi {
  return {
    findings: [F1, F2, F3],
    fileFindingLines: new Map([
      ["src/a.ts", [11, 99]],
      ["src/b.ts", [5]],
    ]),
    showFindings: true,
    pending: false,
    onAction: vi.fn(),
    ...over,
  };
}

function renderViewer(props: Partial<React.ComponentProps<typeof DiffViewer>> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview, shell }}>
      <DiffViewer files={FILES} groups={GROUPS} findings={api()} reviewRan {...props} />
    </NextIntlClientProvider>,
  );
}
const region = (name: string) => screen.getByRole("region", { name });

describe("DiffViewer smart groups", () => {
  it("renders 5 groups in order incl. the empty one; docs/boilerplate start collapsed", async () => {
    const user = userEvent.setup();
    renderViewer();
    expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual([
      "Core",
      "Tests",
      "Wiring",
      "Docs",
      "Boilerplate",
    ]);
    expect(within(region("Wiring")).getByText("0 files")).toBeInTheDocument();
    expect(within(region("Core")).getByText("2 files")).toBeInTheDocument();

    // collapsed: headers visible, file bodies not
    expect(screen.queryByText("docs/a.md")).not.toBeInTheDocument();
    expect(screen.queryByText("pnpm-lock.yaml")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("group-header-boilerplate"));
    expect(within(region("Boilerplate")).getByText("pnpm-lock.yaml")).toBeInTheDocument();
    await user.click(screen.getByTestId("group-header-docs"));
    expect(within(region("Docs")).getByText("docs/a.md")).toBeInTheDocument();

    // core is open by default; the empty group is not expandable
    expect(within(region("Core")).getByText("src/a.ts")).toBeInTheDocument();
    await user.click(screen.getByTestId("group-header-wiring"));
    expect(region("Wiring").children).toHaveLength(1);

    // the header sticks while scrolling the group's files
    expect(screen.getByTestId("group-header-core")).toHaveStyle({ position: "sticky" });
  });

  it("counts FILES with findings, shows the file dot apart from the comment counter", () => {
    const comment = {
      id: 1,
      path: "src/a.ts",
      line: 12,
      side: "RIGHT",
      body: "gh comment",
      user: "u",
      created_at: "2026-01-01T00:00:00Z",
      html_url: "https://x",
      in_reply_to_id: null,
      original_line: 12,
      is_outdated: false,
    } as PrReviewComment;
    const commenting: DiffCommentApi = {
      comments: [comment],
      canComment: false,
      showComments: true,
      posting: false,
      onSubmit: vi.fn(),
    };
    renderViewer({ commenting });
    const core = region("Core");
    // 2 findings in src/a.ts + 1 in src/b.ts → 2 files
    expect(within(core).getByText("● 2")).toHaveAccessibleName("2 files with findings");
    expect(within(core).getAllByRole("img", { name: "This file has review findings" })).toHaveLength(2);
    expect(within(region("Tests")).queryByRole("img")).not.toBeInTheDocument();
    // the GitHub comment counter is a separate element, with its own number
    expect(within(core).getByText("1")).toBeInTheDocument();
  });

  it("puts the card under line 11 with a severity label; line 99 goes to the unanchored block", () => {
    renderViewer();
    const rowWrap = screen.getByText("add11").parentElement!.parentElement!;
    expect(within(rowWrap).getByText("blocker")).toBeInTheDocument();
    expect(within(rowWrap).getByText("Null deref")).toBeInTheDocument();
    expect(within(rowWrap).getByText("Rationale one")).toBeInTheDocument();

    expect(screen.getAllByText("1 finding not on a changed line")).toHaveLength(2);
    expect(screen.getByText("Off screen finding")).toBeInTheDocument();
  });

  it("collapses a card on header click and forwards Accept", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    renderViewer({ findings: api({ onAction }) });
    await user.click(screen.getAllByRole("button", { name: /accept/i })[0]!);
    expect(onAction).toHaveBeenCalledWith("f1", "accept");
    await user.click(screen.getByText("Null deref"));
    expect(screen.queryByText("Rationale one")).not.toBeInTheDocument();
  });

  it("hides cards and the unanchored block when showFindings is off, keeping the label", () => {
    renderViewer({ findings: api({ showFindings: false }) });
    expect(screen.queryByText("Null deref")).not.toBeInTheDocument();
    expect(screen.queryByText(/not on a changed line/)).not.toBeInTheDocument();
    expect(screen.getByText("blocker")).toBeInTheDocument();
  });

  it("renders a dismissed finding muted, with no dot, no label and no group counter", () => {
    const dismissed = finding("f1", { dismissed_at: "2026-01-01T00:00:00Z", title: "Old one" });
    renderViewer({
      findings: api({
        findings: [dismissed],
        fileFindingLines: new Map([["src/a.ts", []]]),
      }),
    });
    expect(screen.getByText("dismissed")).toBeInTheDocument();
    expect(screen.getByText("Old one")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "This file has review findings" })).not.toBeInTheDocument();
    expect(screen.queryByText("blocker")).not.toBeInTheDocument();
    expect(within(region("Core")).queryByText(/^●/)).not.toBeInTheDocument();
  });

  it("opens a docs/boilerplate group by default when it has files with findings", () => {
    const docsFinding = finding("fd", { file: "docs/a.md", start_line: 1, title: "Docs claim is wrong" });
    renderViewer({
      findings: api({
        findings: [docsFinding],
        fileFindingLines: new Map([["docs/a.md", [1]]]),
      }),
    });
    expect(within(region("Docs")).getByText("docs/a.md")).toBeInTheDocument();
    expect(within(region("Docs")).getByText("● 1")).toBeInTheDocument();
    // boilerplate has no findings → stays collapsed; groups without findings get no counter
    expect(screen.queryByText("pnpm-lock.yaml")).not.toBeInTheDocument();
    expect(within(region("Core")).queryByText(/^●/)).not.toBeInTheDocument();
  });

  it("collapses and expands every file of a group with one button", async () => {
    const user = userEvent.setup();
    renderViewer();
    expect(screen.getByText("add11")).toBeInTheDocument();
    await user.click(within(region("Core")).getByRole("button", { name: "Collapse all files" }));
    expect(screen.queryByText("add11")).not.toBeInTheDocument();
    expect(within(region("Core")).getByText("src/a.ts")).toBeInTheDocument(); // the group stays open
    await user.click(within(region("Core")).getByRole("button", { name: "Expand all files" }));
    expect(screen.getByText("add11")).toBeInTheDocument();
  });

  it("shows no counters before a review ran, and a flat list without groups", () => {
    const { unmount } = renderViewer({ reviewRan: false });
    expect(screen.queryByText(/^●/)).not.toBeInTheDocument();
    unmount();
    renderViewer({ groups: null });
    expect(screen.queryAllByRole("region")).toHaveLength(0);
    expect(screen.getAllByText(/\.(ts|md|yaml)$/).map((e) => e.textContent)).toEqual(
      FILES.map((f) => f.path),
    );
  });
});
