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
