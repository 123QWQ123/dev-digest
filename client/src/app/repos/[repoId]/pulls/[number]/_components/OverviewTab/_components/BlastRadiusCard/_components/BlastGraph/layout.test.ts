import { describe, it, expect } from "vitest";
import type { DownstreamImpactReport } from "@devdigest/shared";
import { layoutGraph } from "./layout";

const group = (symbol: string, callers: [string, string][], over: Partial<DownstreamImpactReport> = {}): DownstreamImpactReport => ({
  symbol,
  file: "src/lib.ts",
  callers: callers.map(([file, name], i) => ({ file, name, line: i + 1 })),
  endpoints_affected: [],
  crons_affected: [],
  truncated: false,
  ...over,
});
const link = (file: string, line: number) => `https://example.test/${file}#L${line}`;

describe("layoutGraph", () => {
  it("places symbol, callers and endpoint/cron in three columns and shares a caller between symbols", () => {
    const out = layoutGraph(
      [
        group("a", [["r1.ts", "h1"], ["r2.ts", "h2"]], { endpoints_affected: ["GET /x"], crons_affected: ["job:y"] }),
        group("b", [["r1.ts", "h1"]]),
      ],
      60,
      link,
    );
    const byKind = (k: string) => out.nodes.filter((n) => n.kind === k);
    const xOf = (k: string) => byKind(k)[0]?.x ?? -1;
    expect(byKind("symbol")).toHaveLength(2);
    expect(byKind("caller")).toHaveLength(2); // h1 is shared
    expect(byKind("endpoint")).toHaveLength(1);
    expect(byKind("cron")).toHaveLength(1);
    expect(new Set(byKind("symbol").map((n) => n.x)).size).toBe(1);
    expect(xOf("caller")).toBeGreaterThan(xOf("symbol"));
    expect(xOf("endpoint")).toBeGreaterThan(xOf("caller"));
    expect(byKind("caller")[0]?.href).toBe("https://example.test/r1.ts#L1");
    expect(out.edges).toHaveLength(5); // a→h1, a→h2, a→GET, a→cron, b→h1
    expect(out.edges.filter((e) => e.dashed)).toHaveLength(2);
    expect(out.truncated).toBe(false);
  });

  it("caps the node count and reports truncation", () => {
    const callers: [string, string][] = Array.from({ length: 10 }, (_, i) => [`f${i}.ts`, `fn${i}`]);
    const out = layoutGraph([group("a", callers), group("b", callers)], 5, link);
    expect(out.nodes).toHaveLength(5);
    expect(out.truncated).toBe(true);
    expect(out.edges).toHaveLength(4);
  });

  it("clips long labels but keeps the full title; empty input gives an empty graph", () => {
    const long = "x".repeat(80);
    const out = layoutGraph([group(long, [["a.ts", "h"]])], 60, () => null);
    expect(out.nodes[0]?.label.length ?? 0).toBeLessThan(long.length);
    expect(out.nodes[0]?.title).toBe(long);
    expect(out.nodes.find((n) => n.kind === "caller")?.href).toBeNull();
    expect(layoutGraph([], 60, link).nodes).toEqual([]);
  });
});
