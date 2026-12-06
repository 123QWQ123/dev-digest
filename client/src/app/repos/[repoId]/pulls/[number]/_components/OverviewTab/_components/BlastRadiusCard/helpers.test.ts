import { describe, it, expect } from "vitest";
import { callerHref, canResync, groupKey, unlistedSymbols } from "./helpers";

describe("blast helpers", () => {
  it("resync is offered only where a resync can help", () => {
    expect(["index_partial", "index_failed", "no_data"].every((r) => canResync(r as never))).toBe(true);
    expect(canResync("flag_off")).toBe(false);
    expect(canResync("repo_too_large")).toBe(false);
    expect(canResync(null)).toBe(false);
  });

  it("links pin indexed_sha, fall back to the head sha, and need a repo name", () => {
    expect(callerHref("acme/api", "idx1", "head1", "src/a.ts", 23)).toBe(
      "https://github.com/acme/api/blob/idx1/src/a.ts#L23",
    );
    expect(callerHref("acme/api", null, "head1", "src/a b.ts", 2)).toBe(
      "https://github.com/acme/api/blob/head1/src/a%20b.ts#L2",
    );
    expect(callerHref(null, "idx1", "head1", "src/a.ts", 1)).toBeNull();
  });

  it("counts symbols the server did not list and keys groups by file and symbol", () => {
    const stats = { symbols: 130, callers: 0, endpoints: 0, crons: 0, files: 1 };
    expect(unlistedSymbols({ stats, changed_symbols: new Array(100).fill({ name: "x", file: "f", kind: "k" }) })).toBe(30);
    expect(unlistedSymbols({ stats: { ...stats, symbols: 1 }, changed_symbols: [] })).toBe(1);
    expect(unlistedSymbols({ stats: { ...stats, symbols: 0 }, changed_symbols: [{ name: "x", file: "f", kind: "k" }] })).toBe(0);
    expect(groupKey({ file: "a.ts", symbol: "f" })).toBe("a.ts::f");
  });
});
