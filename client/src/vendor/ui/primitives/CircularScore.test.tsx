import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CircularScore } from "./CircularScore";

describe("CircularScore", () => {
  it("AC-31: 0 leaves the ring empty", () => {
    const { container } = render(<CircularScore score={0} />);

    // only the track: a round-capped arc of length 0 would still paint a coloured dot
    expect(container.querySelectorAll("circle")).toHaveLength(1);
    // the number is still printed for the other users of the ring
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("AC-31: a score above 0 draws its arc", () => {
    const { container } = render(<CircularScore score={1} />);

    // the track and the arc, from the first percent on
    expect(container.querySelectorAll("circle")).toHaveLength(2);
  });
});
