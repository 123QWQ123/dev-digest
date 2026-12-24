import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en/stats.json";
import { AcceptRateTile } from "./AcceptRateTile";

const renderTile = (rate: number | null, accepted: number, dismissed: number) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ stats: messages }}>
      <AcceptRateTile label="Accept rate" rate={rate} accepted={accepted} dismissed={dismissed} />
    </NextIntlClientProvider>,
  );

/** The ring is a drawing: the track circle and, for a rate above 0, the filled arc. */
const circles = (container: HTMLElement) => container.querySelectorAll("circle");

describe("AcceptRateTile", () => {
  it("AC-31: ring filled to 80%", () => {
    const { container } = renderTile(0.8, 4, 1);
    const arc = circles(container)[1]!;
    const unfilled = Number(arc.getAttribute("stroke-dashoffset")) / Number(arc.getAttribute("stroke-dasharray"));

    // AC-31: a fifth of the circle stays empty at 80%
    expect(unfilled).toBeCloseTo(0.2);
    // the ring and the number in it are hidden, so a screen reader hears the percentage once
    expect(screen.getByText("80").closest('[aria-hidden="true"]')).not.toBeNull();
    // and that one reading is the value of the card
    expect(screen.getByText("80%").closest('[aria-hidden="true"]')).toBeNull();
  });

  it.each([
    [null, 0, 0, "based on 0 decided local findings"],
    [1, 1, 0, "based on 1 decided local finding"],
    [0.5, 3, 3, "based on 6 decided local findings"],
  ])("AC-32: rate %s of %i accepted and %i dismissed has the caption", (rate, accepted, dismissed, caption) => {
    renderTile(rate, accepted, dismissed);

    // AC-32: always shown, with "finding" only for exactly 1
    expect(screen.getByText(caption)).toBeInTheDocument();
  });

  it("AC-31: no decided findings show a dash without a ring", () => {
    const { container } = renderTile(null, 0, 0);

    // no rate is a dash, never 0%
    expect(screen.getByText("—")).toBeInTheDocument();
    // and there is nothing for a ring to show
    expect(circles(container)).toHaveLength(0);
  });

  it("AC-32: 0 of 1 keeps the fraction and the small sample label, with an empty ring", () => {
    const { container } = renderTile(0, 0, 1);

    // AC-6: the fraction and the label stay
    expect(screen.getByText("0% (0/1)")).toBeInTheDocument();
    // AC-6: together with the caption
    expect(screen.getByText("small sample")).toBeInTheDocument();
    // D9: the caption repeats the count
    expect(screen.getByText("based on 1 decided local finding")).toBeInTheDocument();
    // AC-31: a rate of 0% is the track alone
    expect(circles(container)).toHaveLength(1);
  });
});
