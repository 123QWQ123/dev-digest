import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en/stats.json";
import { AcceptRate } from "./AcceptRate";
import { TotalCost } from "./TotalCost";

const renderWith = (node: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ stats: messages }}>
      <div data-testid="out">{node}</div>
    </NextIntlClientProvider>,
  );

const text = () => screen.getByTestId("out").textContent;

describe("AcceptRate", () => {
  it.each([
    [0, 0, 1, "0% (0/1) small sample"],
    [0.75, 3, 1, "75% (3/4) small sample"],
    [0.8, 4, 1, "80%"],
    [null, 0, 0, "—"],
  ])("AC-6: rate %s from %i accepted, %i dismissed reads %s", (rate, accepted, dismissed, out) => {
    renderWith(<AcceptRate rate={rate} accepted={accepted} dismissed={dismissed} />);

    // AC-6: 1–4 decided findings show the fraction and the label, 5 do not; no decisions is not 0%
    expect(text()).toBe(out);
  });
});

describe("TotalCost", () => {
  it.each([
    [2, "$1.502 runs without cost"],
    [1, "$1.501 run without cost"],
    [0, "$1.50"],
  ])("AC-5: %i runs of unknown cost are counted next to the total", (runsWithoutCost, out) => {
    renderWith(<TotalCost cost={1.5} runsWithoutCost={runsWithoutCost} />);

    // AC-5: the total leaves unknown costs out and says how many, as visible text
    expect(text()).toBe(out);
  });
});
