import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en/stats.json";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/agents/a1",
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

import { PeriodPicker } from "./PeriodPicker";
import { useStatsPeriod } from "./useStatsPeriod";

function Harness() {
  const { period, setPeriod } = useStatsPeriod();
  return <PeriodPicker value={period} onChange={setPeriod} />;
}

const renderPicker = () =>
  render(
    <NextIntlClientProvider locale="en" messages={{ stats: messages }}>
      <Harness />
    </NextIntlClientProvider>,
  );

// built from local parts, so the expected day and time do not depend on the machine's time zone
const local = (month: number, day: number, hour: number, minute: number) =>
  new Date(2026, month, day, hour, minute).toISOString();

const renderRange = (value: "1" | "7" | "30", start?: string) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ stats: messages }}>
      <PeriodPicker value={value} onChange={vi.fn()} range={start ? { start, days: Number(value) } : undefined} />
    </NextIntlClientProvider>,
  );

const pressed = () => screen.getByRole("button", { pressed: true }).textContent;

beforeEach(() => nav.replace.mockReset());

describe("period choice", () => {
  it.each([
    ["", "30 days"],
    ["period=14", "30 days"],
    ["period=abc", "30 days"],
    ["period=1", "1 day"],
    ["period=7", "7 days"],
    ["period=30", "30 days"],
  ])("AC-2: ?%s shows %s", (search, label) => {
    nav.search = search;
    renderPicker();

    // AC-2: a missing or unknown value falls back to 30 days; a known one is kept
    expect(pressed()).toBe(label);
  });

  it("AC-2: picking writes ?period= and keeps other params", async () => {
    nav.search = "tab=stats";
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole("button", { name: "7 days" }));

    // AC-2: the period is kept in the URL next to the tab, without scrolling the page
    expect(nav.replace).toHaveBeenCalledWith("/agents/a1?tab=stats&period=7", { scroll: false });
  });
});

describe("period range", () => {
  it.each([
    ["30", local(10, 24, 9, 5), "30 days · Nov 24 – now"],
    ["7", local(11, 17, 9, 5), "7 days · Dec 17 – now"],
    ["1", local(11, 23, 14, 20), "1 day · Dec 23 14:20 – now"],
  ] as const)("AC-28: period %s shows its start next to the choice", (value, start, out) => {
    renderRange(value, start);
    const range = screen.getByText(out);

    // AC-28: the range is plain text, not one of the choices of the button group
    expect(screen.getByRole("group", { name: "Period" })).not.toContainElement(range);
    // AC-28: it is read once with the page, not announced on every reload
    expect(range).not.toHaveAttribute("aria-live");
  });

  it("AC-28: no range without loaded numbers", () => {
    renderRange("30");

    // the start is the served one; without it nothing is claimed
    expect(screen.queryByText(/– now/)).not.toBeInTheDocument();
  });

  it("R5-1: the range names the period of the shown numbers, not the pressed one", () => {
    render(
      <NextIntlClientProvider locale="en" messages={{ stats: messages }}>
        <PeriodPicker value="7" onChange={vi.fn()} range={{ start: local(10, 24, 9, 5), days: 30 }} />
      </NextIntlClientProvider>,
    );

    // R5-1: a 30-day start is never labelled "7 days"
    expect(screen.getByText("30 days · Nov 24 – now")).toBeInTheDocument();
    // R5-1: while the choice already shows what was picked
    expect(pressed()).toBe("7 days");
  });
});
