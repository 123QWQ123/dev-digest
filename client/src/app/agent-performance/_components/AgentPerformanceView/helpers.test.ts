import { describe, it, expect } from "vitest";
import { agentColors, formatCostDelta, ringColor } from "./helpers";

describe("formatCostDelta", () => {
  it.each([
    [0.21000000000000002, "+$0.21"],
    [-0.05, "−$0.05"],
    [0.01, "+$0.01"],
    [0.004, "+$0.0040"],
    [1e-17, "$0.00"],
    [0, "$0.00"],
  ])("AC-9: %s reads %s", (delta, out) => {
    // AC-9: the difference is signed and in cents; below a cent it keeps its digits, float noise is zero
    expect(formatCostDelta(delta)).toBe(out);
  });
});

describe("agent icon colours", () => {
  const part = (key: string | null, value = 1) => ({ key, label: "", value });

  it("AC-33: colour by ring position, repeating after 7", () => {
    // AC-33: seven different colours in turn
    expect(new Set([0, 1, 2, 3, 4, 5, 6].map(ringColor)).size).toBe(7);
    // AC-33: the eighth part starts over, in the icons as in the ring
    expect(ringColor(7)).toBe(ringColor(0));
    // AC-33: and the colour of an agent is the one of its position
    expect([...agentColors([part("a"), part("b")])]).toEqual([
      ["a", ringColor(0)],
      ["b", ringColor(1)],
    ]);
  });

  it("AC-33: the part of deleted agents keeps its position, a free agent next to paid ones has a colour", () => {
    const colors = agentColors([part("a", 2), part(null, 1), part("b", 0)]);

    // AC-33: the third part keeps the third colour; the part without a key belongs to no agent
    expect([...colors]).toEqual([
      ["a", ringColor(0)],
      ["b", ringColor(2)],
    ]);
  });

  it.each([
    ["no known cost", []],
    ["a split of zeros", [part("a", 0), part("b", 0)]],
  ])("AC-33: none for %s, which has no ring", (_case, parts) => {
    // AC-33: without a ring no agent has a colour in it
    expect(agentColors(parts).size).toBe(0);
  });
});
