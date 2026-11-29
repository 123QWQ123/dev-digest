import { describe, it, expect } from "vitest";
import { modelLabel, toModelOptions } from "./model-label";

describe("modelLabel", () => {
  it("renders live (OpenRouter) pricing and context without a marker", () => {
    expect(
      modelLabel({ id: "deepseek/deepseek-v4-flash", pricing: { promptPerM: 0.09, completionPerM: 0.18 }, contextLength: 1_048_576 }),
    ).toBe("deepseek/deepseek-v4-flash — $0.090/$0.180 per 1M · 1M ctx");
  });

  it("prefixes a static approximate price with ≈", () => {
    expect(
      modelLabel({ id: "claude-sonnet-5-5", pricing: { promptPerM: 2, completionPerM: 10 }, pricingApprox: true }),
    ).toBe("claude-sonnet-5-5 — ≈$2.00/$10.00 per 1M");
  });

  it("free models show $0/$0", () => {
    expect(modelLabel({ id: "x:free", pricing: { promptPerM: 0, completionPerM: 0 } })).toBe("x:free — $0/$0 per 1M");
  });
});

describe("toModelOptions", () => {
  it("keeps unpriced models as bare ids (listed after priced ones)", () => {
    expect(toModelOptions([{ id: "gpt-realtime" }, { id: "gpt-4.1", pricing: { promptPerM: 2, completionPerM: 8 }, pricingApprox: true }])).toEqual([
      { value: "gpt-4.1", label: "gpt-4.1 — ≈$2.00/$8.00 per 1M" },
      "gpt-realtime",
    ]);
  });
});

describe("model order", () => {
  const free = (id: string) => ({ id, pricing: { promptPerM: 0, completionPerM: 0 } });
  const paid = (id: string, p = 1) => ({ id, pricing: { promptPerM: p, completionPerM: p } });

  const ids = (opts: ReturnType<typeof toModelOptions>) => opts.map((o) => (typeof o === "string" ? o : o.value));

  it("orders free → paid cheapest-first → unpriced, ties keep the provider order", () => {
    expect(ids(toModelOptions([paid("p3", 3), { id: "u1" }, free("f1"), paid("p1", 1), { id: "u2" }, free("f2"), paid("p1b", 1)]))).toEqual(
      ["f1", "f2", "p1", "p1b", "p3", "u1", "u2"],
    );
  });

  it("compares by input + output price", () => {
    const a = { id: "a", pricing: { promptPerM: 5, completionPerM: 1 } }; // 6
    const b = { id: "b", pricing: { promptPerM: 0.1, completionPerM: 2 } }; // 2.1
    const c = { id: "c", pricing: { promptPerM: 0.04, completionPerM: 0 } }; // 0.04
    const d = { id: "d", pricing: { promptPerM: 0.029, completionPerM: 0.03 } }; // 0.059
    expect(ids(toModelOptions([a, b, d, c]))).toEqual(["c", "d", "b", "a"]);
  });

  it("does not mutate the input list", () => {
    const list = [paid("p1"), free("f1")];
    toModelOptions(list);
    expect(list.map((m) => m.id)).toEqual(["p1", "f1"]);
  });
});
