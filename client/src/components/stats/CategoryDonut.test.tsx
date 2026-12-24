import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { CategoryCount } from "@devdigest/shared";
import statsMessages from "../../../messages/en/stats.json";
import { CategoryDonut } from "./CategoryDonut";

const EMPTY = "Nothing to split.";

// the real Donut: its sectors render in jsdom, so the ring itself can be checked
const renderDonut = (data: CategoryCount[]) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ stats: statsMessages }}>
      <CategoryDonut data={data} empty={EMPTY} />
    </NextIntlClientProvider>,
  );

/** Legend rows as "category count · share%", in screen order; a row's label carries its name as a title. */
const rows = () => screen.queryAllByTitle(/./).map((label) => `${label.textContent} ${label.nextSibling?.textContent}`);

/** Colours of the parts the ring really draws; the drawing has no accessible handle. */
const partColours = (container: HTMLElement) =>
  [...container.querySelectorAll("path.recharts-sector")].map((path) => path.getAttribute("fill"));

describe("CategoryDonut", () => {
  it("AC-35: security 1 · 50%, bug 1 · 50%", () => {
    renderDonut([
      { category: "security", count: 1 },
      { category: "bug", count: 1 },
    ]);

    // AC-35: each category shows its count and its share of the ring's total
    expect(rows().slice(0, 2)).toEqual(["security 1 · 50%", "bug 1 · 50%"]);
    // AC-30: the share is of the total in the centre
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("AC-35: each share is rounded on its own and is not adjusted to 100%", () => {
    renderDonut([
      { category: "security", count: 1 },
      { category: "bug", count: 1 },
      { category: "perf", count: 1 },
    ]);

    // AC-35: a third is 33% three times, 99% in all (spec, Rounding)
    expect(rows().slice(0, 3)).toEqual(["security 1 · 33%", "bug 1 · 33%", "perf 1 · 33%"]);
  });

  it("AC-35: a category under 0.5% shows its count and 0%", () => {
    renderDonut([
      { category: "security", count: 200 },
      { category: "style", count: 1 },
    ]);

    // AC-35: 1 of 201 is under half a percent, the count still says there is a finding
    expect(rows()).toContain("style 1 · 0%");
    // AC-35: 200 of 201 rounds up to the whole percent on its own
    expect(rows()).toContain("security 200 · 100%");
  });

  it("AC-36: five rows in the order security, bug, perf, style, test, whatever order is served", () => {
    const { container } = renderDonut([
      { category: "test", count: 9 },
      { category: "bug", count: 3 },
    ]);

    // AC-36: all five in the fixed order, those without findings as 0 · 0%
    expect(rows()).toEqual(["security 0 · 0%", "bug 3 · 25%", "perf 0 · 0%", "style 0 · 0%", "test 9 · 75%"]);
    // AC-36: a category with 0 has a row but no part in the ring; only bug and test are drawn
    expect(partColours(container)).toEqual(["var(--warn)", "var(--ok)"]);
    // AC-30: 9 test and 3 bug findings
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("AC-36: one category with all findings fills the ring", () => {
    const { container } = renderDonut([{ category: "security", count: 4 }]);

    // AC-36: it is 100%, the other four are still listed
    expect(rows()).toEqual(["security 4 · 100%", "bug 0 · 0%", "perf 0 · 0%", "style 0 · 0%", "test 0 · 0%"]);
    // spec, rev 4 edge cases: the ring is one part
    expect(partColours(container)).toEqual(["var(--crit)"]);
  });

  it.each([
    ["no category served", [] as CategoryCount[]],
    ["only a count of 0", [{ category: "security", count: 0 }]],
  ])("AC-36: without findings (%s) there is the text, no ring and no zero rows", (_case, data) => {
    const { container } = renderDonut(data);

    // D14: the current text of the tab stays
    expect(screen.getByText(EMPTY)).toBeInTheDocument();
    // D14: not five zero rows
    expect(rows()).toEqual([]);
    // D14: and no ring
    expect(partColours(container)).toEqual([]);
  });

  it("AC-36: a stored category outside the five follows them, in the neutral colour", () => {
    const { container } = renderDonut([
      { category: "docs", count: 2 },
      { category: "constructor", count: 1 },
      { category: "security", count: 1 },
    ]);

    // AC-36: after the five, in the served order, so that the counts add up to the centre
    expect(rows()).toEqual([
      "security 1 · 25%",
      "bug 0 · 0%",
      "perf 0 · 0%",
      "style 0 · 0%",
      "test 0 · 0%",
      "docs 2 · 50%",
      "constructor 1 · 25%",
    ]);
    // 1 + 2 + 1 findings
    expect(screen.getByText("4")).toBeInTheDocument();
    // unknown categories are muted, also one named like a member of every object
    expect(partColours(container)).toEqual(["var(--crit)", "var(--text-muted)", "var(--text-muted)"]);
  });

  it("AC-36: every row, also with 0, is text for a screen reader and the ring stays hidden", () => {
    const { container } = renderDonut([{ category: "security", count: 1 }]);
    const labels = screen.getAllByTitle(/./);

    // spec, Accessibility rev 4: all five rows are there to be read
    expect(labels).toHaveLength(5);
    // spec, Accessibility rev 4: none of them sits in the hidden part
    expect(labels.filter((label) => label.closest('[aria-hidden="true"]'))).toEqual([]);
    // spec, Accessibility rev 4: the drawing itself is hidden
    expect(container.querySelector("path.recharts-sector")!.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
