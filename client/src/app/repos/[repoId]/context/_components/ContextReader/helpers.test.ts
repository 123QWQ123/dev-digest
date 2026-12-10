import { describe, it, expect } from "vitest";
import type { SpecFile } from "@/lib/types";
import { filterDocs, resolveSelection, selectionUrl, sumTokens, truncateStart } from "./helpers";

const doc = (path: string, tokens = 1): SpecFile => ({ path, tokens, type: "docs" });

describe("truncateStart", () => {
  it("keeps short paths and cuts long ones from the start so the file name stays", () => {
    expect(truncateStart("docs/a.md", 20)).toBe("docs/a.md");
    expect(truncateStart("docs/adr/0007-long-title.md", 12)).toBe("…ng-title.md");
    expect(truncateStart("docs/adr/0007-long-title.md", 12)).toHaveLength(12);
    expect(truncateStart("abcdef", 1)).toBe("abcdef");
  });
});

describe("filterDocs / sumTokens", () => {
  it("filters by case-insensitive path substring and sums tokens", () => {
    const docs = [doc("specs/A.md", 5), doc("docs/adr/b.md", 7)];
    expect(filterDocs(docs, "  ADR ").map((d) => d.path)).toEqual(["docs/adr/b.md"]);
    expect(filterDocs(docs, "")).toBe(docs);
    expect(sumTokens(docs)).toBe(12);
  });
});

describe("resolveSelection / selectionUrl", () => {
  const docs = [doc("a.md"), doc("b.md")];
  it("prefers ?path=, falls back to the first document, flags an unlisted path", () => {
    expect(resolveSelection("b.md", docs)).toEqual({ path: "b.md", found: true });
    expect(resolveSelection(null, docs)).toEqual({ path: "a.md", found: true });
    expect(resolveSelection("gone.md", docs)).toEqual({ path: "gone.md", found: false });
    expect(resolveSelection(null, [])).toEqual({ path: null, found: false });
  });
  it("encodes the path", () => {
    expect(selectionUrl("docs/a b.md")).toBe("?path=docs%2Fa%20b.md");
  });
});
