import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Donut } from "./Donut";

const segments = [
  { label: "alpha", value: 1, color: "var(--accent)" },
  { label: "beta", value: 2, color: "var(--ok)" },
];
/** Hole of the default ring: 130 px wide with a 22 px stroke on each side. */
const HOLE_PX = 86;

describe("Donut centre", () => {
  it.each([
    ["44", 20],
    ["$0.21", 20],
    ["$1234.56", 16],
  ])("AC-29: the centre text %s is shown and fits the hole", (center, fontSize) => {
    render(<Donut segments={segments} center={center} />);
    const text = screen.getByText(center);

    // AC-29: short totals are at most 20 px, a long one shrinks
    expect(text.style.fontSize).toBe(`${fontSize}px`);
    // at 0.6 em a character the whole text is narrower than the hole (jsdom cannot measure it)
    expect(center.length * 0.6 * fontSize).toBeLessThanOrEqual(HOLE_PX);
    // the total is real text for a screen reader, not part of the hidden drawing
    expect(text.closest('[aria-hidden="true"]')).toBeNull();
  });

  it.each([
    ["a 14-character text", "x".repeat(14), 130, 9],
    ["a 17-character text", "x".repeat(17), 130, 8],
    ["a 40-character text", "x".repeat(40), 130, 8],
    ["a hole narrower than the padding", "44", 46, 8],
    ["a ring without a hole", "44", 44, 8],
  ])("R5-4: %s never goes below 8 px", (_case, center, size, fontSize) => {
    render(<Donut segments={segments} center={center} size={size} />);

    // R5-4: the size still follows the room, but 8 px is the smallest readable one
    expect(screen.getByText(center).style.fontSize).toBe(`${fontSize}px`);
  });

  it("AC-29: only the drawing is hidden from screen readers, and nothing in it takes focus", () => {
    const { container } = render(<Donut segments={segments} center="44" />);
    const drawing = container.querySelector('[aria-hidden="true"]')!;

    // the real ring is drawn inside the hidden wrapper, one sector per part
    expect(drawing.querySelectorAll(".recharts-pie-sector")).toHaveLength(2);
    // a focus stop inside a hidden drawing would be silent, so there is none
    expect([...drawing.querySelectorAll("[tabindex]")].filter((e) => e.getAttribute("tabindex") !== "-1")).toEqual([]);
    // the legend names every part and stays readable
    expect(screen.getByText("alpha").closest('[aria-hidden="true"]')).toBeNull();
  });

  it("adds no centre text when none is given", () => {
    const { container } = render(<Donut segments={segments} />);

    // other users of the ring keep their legend and nothing else
    expect(container.textContent).toBe("alpha$1.00beta$2.00");
  });
});
