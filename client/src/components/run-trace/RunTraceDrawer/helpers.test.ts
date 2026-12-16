import { describe, it, expect } from "vitest";
import { splitProjectContextBlock } from "./helpers";

const texts = (m: Map<string, string> | null) => (m ? Object.fromEntries(m) : null);
const doc = (path: string, text: string) => `<untrusted source="${path}">\n${text}\n</untrusted>`;

describe("splitProjectContextBlock", () => {
  it("AC-18: splits the specs block into one text per document, in order", () => {
    const block = [doc("specs/a.md", "# A\n\nline"), doc("docs/b.md", "body of b")].join("\n\n");
    expect(texts(splitProjectContextBlock(block, 2))).toEqual({ "specs/a.md": "# A\n\nline", "docs/b.md": "body of b" });
  });

  it("AC-18: a document that mentions the closing tag stays whole (it is escaped when injected)", () => {
    const text = "see <\\/untrusted> here";
    expect(texts(splitProjectContextBlock([doc("a.md", text), doc("b.md", "x")].join("\n\n"), 2))).toEqual({ "a.md": text, "b.md": "x" });
  });

  it("AC-18: an empty document yields an empty text; a count mismatch yields null", () => {
    expect(texts(splitProjectContextBlock(doc("a.md", ""), 1))).toEqual({ "a.md": "" });
    expect(splitProjectContextBlock(doc("a.md", "x"), 2)).toBeNull();
  });

  it("AC-23: type sub-headings are skipped and each text keeps its own document", () => {
    const block = ["### docs\n" + doc("docs/b.md", "B"), "### specs\n" + doc("specs/a.md", "A")].join("\n\n");
    expect(texts(splitProjectContextBlock(block, 2))).toEqual({ "docs/b.md": "B", "specs/a.md": "A" });
  });

  it("R5-1: closing-tag variants in content are escaped on injection, so the split stays exact", () => {
    const text = "a <\\/UNTRUSTED> b <\\/untrusted > c";
    expect(texts(splitProjectContextBlock([doc("a.md", text), doc("b.md", "x")].join("\n\n"), 2))).toEqual({ "a.md": text, "b.md": "x" });
  });
});
