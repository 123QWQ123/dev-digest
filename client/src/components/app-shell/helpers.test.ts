import { describe, expect, it } from "vitest";
import { NAV } from "@devdigest/ui";
import { activeKeyFor } from "./helpers";

describe("Project Context sidebar item", () => {
  it("AC-17: /repos/x/context activates the 'context' item, which lives in the WORKSPACE group", () => {
    expect(activeKeyFor("/repos/x/context")).toBe("context");
    const workspace = NAV.find((g) => g.section === "WORKSPACE");
    expect(workspace?.items.map((i) => i.key)).toContain("context");
  });
});

describe("Agent Performance sidebar item", () => {
  it("AC-7: GLOBAL has Agent Performance, active on /agent-performance", () => {
    const global = NAV.find((g) => g.section === "GLOBAL")?.items.map((i) => [i.label, i.href]);

    // AC-7: the item sits in GLOBAL after Multi-Agent Review and opens the page
    expect(global?.slice(0, 2)).toEqual([
      ["Multi-Agent Review", "/multi-agent-review"],
      ["Agent Performance", "/agent-performance"],
    ]);
    // the open page is highlighted in the sidebar
    expect(activeKeyFor("/agent-performance")).toBe("agent-performance");
  });

  it.each([
    ["/ci", "ci-runs"],
    ["/evals", "evals"],
    ["/evals/a1", "evals"],
  ])("%s highlights the sidebar item %s", (path, key) => {
    // the active key has to equal the item's key in the nav, or nothing is highlighted
    expect(activeKeyFor(path)).toBe(key);
    // the item exists under that key
    expect(NAV.flatMap((g) => g.items).map((i) => i.key)).toContain(key);
  });
});
