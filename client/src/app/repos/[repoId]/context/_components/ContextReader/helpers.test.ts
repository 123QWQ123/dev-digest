import { describe, it, expect } from "vitest";
import type { SpecFile } from "@/lib/types";
import { filterDocs, resolveSelection, selectionUrl, splitDocPath, sumTokens } from "./helpers";

const doc = (path: string, tokens = 1): SpecFile => ({ path, tokens, type: "docs" });

describe("splitDocPath", () => {
  it("splits a path into file name and folder (trailing slash); a root file has no folder", () => {
    expect(splitDocPath("docs/adr/b.md")).toEqual({ name: "b.md", dir: "docs/adr/" });
    expect(splitDocPath("README.md")).toEqual({ name: "README.md", dir: "" });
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
