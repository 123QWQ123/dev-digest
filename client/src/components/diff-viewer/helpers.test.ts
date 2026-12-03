import { describe, it, expect } from "vitest";
import type { PrFile } from "@devdigest/shared";
import { diffSummary } from "./helpers";

describe("diffSummary", () => {
  it("sums additions/deletions, treating missing counts as 0", () => {
    const files = [
      { path: "a", additions: 3, deletions: 1, patch: null },
      { path: "b", additions: null, deletions: 2, patch: null },
    ] as unknown as PrFile[];
    expect(diffSummary(files)).toEqual({ files: 2, additions: 3, deletions: 3 });
    expect(diffSummary([])).toEqual({ files: 0, additions: 0, deletions: 0 });
  });
});
