import { describe, it, expect } from "vitest";
import { assembleText } from "./assemble-text.js";

describe("assembleText", () => {
  it("keeps every text block, not only the final one the SDK reports as result", () => {
    const text = assembleText(["```ts\nexpect(x).toBe(1);\n```", "Summary: 11 tests."], "Summary: 11 tests.");
    // The judge must see the code block, which the SDK's result (last block only) drops.
    expect(text).toContain("expect(x).toBe(1);");
    // The summary block is still part of the answer.
    expect(text).toContain("Summary: 11 tests.");
  });

  it("falls back to the SDK result when no text block was collected", () => {
    // Nothing streamed (e.g. an early error): the result text is the only answer there is.
    expect(assembleText([], "final answer")).toBe("final answer");
    // Whitespace-only blocks count as no text.
    expect(assembleText(["  ", "\n"], "final answer")).toBe("final answer");
  });
});
