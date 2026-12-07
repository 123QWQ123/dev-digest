import { describe, it, expect } from "vitest";
import type { IntentSource } from "@devdigest/shared";
import { missingKeyProvider, sourceRef } from "./helpers";

describe("IntentCard helpers", () => {
  it.each([
    [undefined, null],
    [null, null],
    ["openrouter", null],
    [{}, null],
    [{ provider: 42 }, null],
    [{ provider: "" }, null],
    [{ provider: "openrouter" }, "openrouter"],
  ])("missingKeyProvider(%j) → %j", (details, expected) => {
    expect(missingKeyProvider(details)).toBe(expected);
  });

  it("sourceRef: the ref for referenced sources, empty for ref-less ones", () => {
    const src: IntentSource = { kind: "description", ref: null, chars: 1, tokens: 1, status: "used" };
    expect(sourceRef(src)).toBe("");
    expect(sourceRef({ ...src, kind: "issue", ref: "#4" })).toBe("#4");
  });
});
