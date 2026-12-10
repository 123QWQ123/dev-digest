import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import brief from "@/../messages/en/brief.json";
import type { BriefFocusItem } from "@devdigest/shared";
import { ReviewFocusCard } from "./ReviewFocusCard";
import { renderWithBrief } from "../../test-utils";

afterEach(cleanup);

const CHANGED = new Set(["src/a.ts", "src/b.ts"]);
const item = (file: string, line: number | null, reason: string): BriefFocusItem => ({ file, line, reason });

function renderFocus(items: BriefFocusItem[], onOpenFile = vi.fn()) {
  renderWithBrief(<ReviewFocusCard items={items} changedFiles={CHANGED} onOpenFile={onOpenFile} />);
  return onOpenFile;
}

describe("ReviewFocusCard", () => {
  it("AC-22: items keep model order as `file:line — reason` / `file — reason`, with a count badge, max 10", () => {
    renderFocus([item("src/b.ts", 4, "second file first"), item("src/a.ts", null, "no line")]);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["src/b.ts:4 — second file first", "src/a.ts — no line"]);
    expect(screen.getByText("REVIEW FOCUS — READ THESE FIRST")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    cleanup();

    renderFocus(Array.from({ length: 12 }, (_, i) => item("src/a.ts", i + 1, `r${i}`)));
    expect(screen.getAllByRole("button")).toHaveLength(10);
    expect(screen.getByText("10")).toBeInTheDocument();
  });

  it("AC-27: no items shows the empty text", () => {
    renderFocus([]);
    expect(screen.getByText("No specific starting points — read the core files first.")).toBeInTheDocument();
  });

  it("AC-23: click, Enter and Space open the changed file at its line; a blast-only file stays with a note", async () => {
    const user = userEvent.setup();
    const onOpenFile = renderFocus([item("src/a.ts", 11, "core"), item("src/caller.ts", 5, "only blast")]);
    const core = screen.getByRole("button", { name: "src/a.ts:11 — core" });
    await user.click(core);
    core.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onOpenFile.mock.calls).toEqual([
      [{ file: "src/a.ts", line: 11 }],
      [{ file: "src/a.ts", line: 11 }],
      [{ file: "src/a.ts", line: 11 }],
    ]);

    await user.click(screen.getByRole("button", { name: "src/caller.ts:5 — only blast" }));
    expect(onOpenFile).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("status")).toHaveTextContent("File not in this PR's diff");
  });

  it("R2-6: the note sits in an always-mounted status region and resets when the focus items change", async () => {
    const user = userEvent.setup();
    const view = renderWithBrief(
      <ReviewFocusCard items={[item("src/caller.ts", 5, "only blast")]} changedFiles={CHANGED} onOpenFile={vi.fn()} />,
    );
    const region = screen.getByRole("status");
    expect(region).toBeEmptyDOMElement();
    await user.click(screen.getByRole("button", { name: "src/caller.ts:5 — only blast" }));
    expect(region).toHaveTextContent("File not in this PR's diff");

    view.rerender(
      <NextIntlClientProvider locale="en" messages={{ brief }}>
        <ReviewFocusCard items={[item("src/caller.ts", 6, "other")]} changedFiles={CHANGED} onOpenFile={vi.fn()} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("status")).toBe(region);
    expect(region).toBeEmptyDOMElement();
  });
});
