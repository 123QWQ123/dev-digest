import { describe, it, expect } from "vitest";
import type { IntentSource } from "@devdigest/shared";
import { SOURCE_STATUS_KEY, confidenceColors, missingKeyProvider, sourceRef } from "./helpers";

describe("IntentCard helpers", () => {
  it("confidenceColors: a distinct palette per level", () => {
    expect(confidenceColors("high").color).toBe("var(--ok)");
    expect(confidenceColors("medium").color).toBe("var(--warn)");
    expect(confidenceColors("low").color).toBe("var(--text-muted)");
  });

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

  it("source status suffix only for non-used sources; ref-less sources render an empty ref", () => {
    expect(SOURCE_STATUS_KEY.used).toBeNull();
    expect(SOURCE_STATUS_KEY.unresolved).toBe("unresolved");
    const src: IntentSource = { kind: "description", ref: null, chars: 1, tokens: 1, status: "used" };
    expect(sourceRef(src)).toBe("");
    expect(sourceRef({ ...src, kind: "issue", ref: "#4" })).toBe("#4");
  });
});
