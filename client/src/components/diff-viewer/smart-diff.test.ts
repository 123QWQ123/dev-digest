import { describe, it, expect } from "vitest";
import type { PrFile, SmartDiffResponse } from "@devdigest/shared";
import { alignGroups, fileFindingLines, filesWithFindings } from "./smart-diff";

const pf = (path: string): PrFile => ({ path, additions: 1, deletions: 0, patch: null });
const sf = (path: string, finding_lines: number[] = []) => ({
  path,
  additions: 1,
  deletions: 0,
  finding_lines,
});
const sd = (groups: SmartDiffResponse["groups"]): SmartDiffResponse => ({
  groups,
  split_suggestion: { too_big: false, total_lines: 0, proposed_splits: [] },
  round_review_ids: [],
});

describe("alignGroups", () => {
  const files = [pf("b.ts"), pf("a.test.ts"), pf("a.ts"), pf("lock.yaml")];
  const smart = sd([
    { role: "core", files: [sf("a.ts"), sf("b.ts")] }, // server order differs from GitHub order
    { role: "tests", files: [sf("a.test.ts")] },
    { role: "wiring", files: [] },
    { role: "docs", files: [] },
    { role: "boilerplate", files: [sf("lock.yaml")] },
  ]);

  it("keeps the server group order and re-sorts files inside a group by GitHub order", () => {
    const out = alignGroups(files, smart)!;
    expect(out.map((g) => g.role)).toEqual(["core", "tests", "wiring", "docs", "boilerplate"]);
    expect(out[0]!.files.map((x) => x.path)).toEqual(["b.ts", "a.ts"]);
    expect(out[2]!.files).toEqual([]);
  });

  it("returns null when the path sets differ (stale smart-diff)", () => {
    expect(alignGroups([...files, pf("new.ts")], smart)).toBeNull();
    expect(alignGroups(files.slice(1), smart)).toBeNull();
    expect(alignGroups([pf("x.ts"), pf("a.test.ts"), pf("a.ts"), pf("lock.yaml")], smart)).toBeNull();
  });
});

describe("fileFindingLines / filesWithFindings", () => {
  it("counts FILES with findings, not lines", () => {
    const smart = sd([{ role: "core", files: [sf("a.ts", [1, 2]), sf("b.ts", [5]), sf("c.ts")] }]);
    const lines = fileFindingLines(smart);
    expect(lines.get("a.ts")).toEqual([1, 2]);
    expect(filesWithFindings(smart.groups[0]!, lines)).toBe(2);
    expect(filesWithFindings({ files: [] }, lines)).toBe(0);
  });
});
