import { describe, it, expect } from "vitest";
import { diffTargetFrom, parseLineParam } from "./helpers";

describe("parseLineParam", () => {
  it.each([
    ["12", 12],
    ["0", null],
    ["-3", null],
    ["1.5", null],
    ["abc", null],
    ["", null],
    [null, null],
  ])("%s → %s", (raw, out) => {
    expect(parseLineParam(raw)).toBe(out);
  });
});

describe("diffTargetFrom", () => {
  const files = [{ path: "src/a.ts" }, { path: "a:12" }];
  it("matches only the PR's own files, exactly", () => {
    expect(diffTargetFrom("src/a.ts", "11", files)).toEqual({ file: "src/a.ts", line: 11 });
    expect(diffTargetFrom("a:12", null, files)).toEqual({ file: "a:12", line: null });
    expect(diffTargetFrom("src/other.ts", "1", files)).toBeNull();
    expect(diffTargetFrom("<img onerror=x>", null, files)).toBeNull();
    expect(diffTargetFrom(null, "3", files)).toBeNull();
    expect(diffTargetFrom("src/a.ts", "3", undefined)).toBeNull();
  });
});
