import { describe, it, expect } from "vitest";
import type { FindingRecord, ReviewRecord } from "@devdigest/shared";
import {
  findingsByPath,
  isCounted,
  reviewRanFor,
  roundFindings,
  partitionFindings,
  topSeverity,
} from "./findings";

const f = (id: string, over: Partial<FindingRecord> = {}): FindingRecord =>
  ({
    id,
    severity: "WARNING",
    file: "src/a.ts",
    start_line: 10,
    dismissed_at: null,
    ...over,
  }) as FindingRecord;

const review = (id: string, agent: string | null, findings: FindingRecord[], kind = "review") =>
  ({ id, agent_id: agent, kind, findings }) as unknown as ReviewRecord;

describe("roundFindings", () => {
  const reviews = [
    review("a-new", "A", [f("1")]),
    review("b", "B", [f("2")]),
    review("a-old", "A", [f("3")]),
  ];

  it("returns only the findings of the server-chosen round, in round order", () => {
    expect(roundFindings(reviews, ["b", "a-new"]).map((x) => x.id)).toEqual(["2", "1"]);
  });

  it("is empty without a round and skips ids missing from the reviews cache", () => {
    expect(roundFindings(reviews, [])).toEqual([]);
    expect(roundFindings(reviews, ["gone", "b"]).map((x) => x.id)).toEqual(["2"]);
  });
});

describe("reviewRanFor", () => {
  it("follows the server round once loaded, else any stored review (not comments)", () => {
    const comment = review("c", null, [], "comment");
    expect(reviewRanFor([review("r", "A", [])], [])).toBe(false);
    expect(reviewRanFor([], ["r"])).toBe(true);
    expect(reviewRanFor([comment], undefined)).toBe(false);
    expect(reviewRanFor([comment, review("r", "A", [])], undefined)).toBe(true);
  });
});

describe("partitionFindings / findingsByPath", () => {
  it("splits anchored vs unanchored by rendered RIGHT keys", () => {
    const { byKey, unanchored } = partitionFindings(
      [f("1", { start_line: 11 }), f("2", { start_line: 99 }), f("3", { start_line: 11 })],
      new Set(["RIGHT:10", "RIGHT:11"]),
    );
    expect(byKey.get("RIGHT:11")!.map((x) => x.id)).toEqual(["1", "3"]);
    expect(unanchored.map((x) => x.id)).toEqual(["2"]);
  });

  it("groups by file path", () => {
    const m = findingsByPath([f("1"), f("2", { file: "b.ts" }), f("3")]);
    expect(m.get("src/a.ts")!.map((x) => x.id)).toEqual(["1", "3"]);
    expect(m.get("b.ts")!).toHaveLength(1);
  });
});

describe("topSeverity", () => {
  it("picks the most severe counted finding and ignores dismissed ones", () => {
    expect(topSeverity([f("1", { severity: "SUGGESTION" }), f("2", { severity: "WARNING" })])).toBe("WARNING");
    expect(
      topSeverity([f("1", { severity: "CRITICAL", dismissed_at: "2026-01-01" }), f("2", { severity: "SUGGESTION" })]),
    ).toBe("SUGGESTION");
    expect(topSeverity([f("1", { dismissed_at: "2026-01-01" })])).toBeNull();
    expect(topSeverity([])).toBeNull();
    expect(isCounted(f("1"))).toBe(true);
  });
});
