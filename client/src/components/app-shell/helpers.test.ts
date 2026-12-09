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
