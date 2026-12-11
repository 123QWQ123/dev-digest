import { describe, it, expect } from "vitest";
import type { ContextAttachment, SpecFile } from "@/lib/types";
import { buildRows, effectiveTokens, matchesFilter, move, serializedPreview, sumTokens, toggle, splitPath } from "./helpers";

const file = (path: string, tokens: number): SpecFile => ({ path, tokens, type: "docs" });
const item = (path: string, tokens: number, missing = false): ContextAttachment => ({ path, tokens, missing, type: "docs" });

describe("ContextAttachTab helpers", () => {
  it("buildRows: attached first in saved order (missing kept), the rest by path", () => {
    const rows = buildRows([file("docs/c.md", 1), file("docs/a.md", 2), file("docs/b.md", 3)], [item("docs/b.md", 3), item("gone.md", 0, true)]);
    expect(rows.map((r) => [r.path, r.attached, r.missing])).toEqual([
      ["docs/b.md", true, false],
      ["gone.md", true, true],
      ["docs/a.md", false, false],
      ["docs/c.md", false, false],
    ]);
  });

  it("toggle appends or removes; move clamps", () => {
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
    expect(move(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"]);
    expect(move(["a", "b", "c"], "c", -5)).toEqual(["c", "a", "b"]);
    expect(move(["a"], "zz", 0)).toEqual(["a"]);
  });

  it("sumTokens ignores missing and unattached rows", () => {
    expect(
      sumTokens([
        { attached: true, missing: false, tokens: 100 },
        { attached: true, missing: true, tokens: 50 },
        { attached: false, missing: false, tokens: 7 },
      ]),
    ).toBe(100);
  });

  it("matchesFilter is a case-insensitive substring; effectiveTokens sums included entries only; splitPath dims the folder", () => {
    expect(matchesFilter("Docs/Arch.md", " arch ")).toBe(true);
    expect(matchesFilter("docs/a.md", "zzz")).toBe(false);
    const src = { kind: "agent" as const, name: "x" };
    expect(
      effectiveTokens([
        { path: "a", source: src, tokens: 10, status: "included" },
        { path: "b", source: src, tokens: 5, status: "over_budget" },
        { path: "c", source: src, tokens: 0, status: "missing" },
        { path: "d", source: src, tokens: 7, status: "included" },
      ]),
    ).toBe(17);
    expect(splitPath("docs/adr/c.md")).toEqual({ dir: "docs/adr/", name: "c.md" });
    expect(splitPath("c.md")).toEqual({ dir: "", name: "c.md" });
  });

  it("AC-23: serializedPreview groups attached present docs by type, first appearance first, order kept inside", () => {
    const row = (path: string, type: "specs" | "docs" | "insights" | null, attached = true, missing = false) => ({
      path,
      type,
      attached,
      missing,
      tokens: 1,
    });
    const rows = [
      row("docs/a.md", "docs"),
      row("specs/b.md", "specs"),
      row("gone.md", null, true, true),
      row("docs/c.md", "docs"),
      row("insights/d.md", "insights"),
      row("specs/x.md", "specs", false),
    ];
    expect(serializedPreview(rows, "## Project context")).toBe(
      ["## Project context", "### docs", "docs/a.md", "docs/c.md", "### specs", "specs/b.md", "### insights", "insights/d.md"].join("\n"),
    );
  });
});
