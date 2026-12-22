import { describe, it, expect } from "vitest";
import { judgePrompt, scoreVerdict } from "./llm-judge.js";

const PRACTICES = ["uses fake timers", "restores timers in afterEach", "no snapshots"];
const pass = (practice: string) => ({ practice, passed: true, evidence: "q" });
const fail = (practice: string) => ({ practice, passed: false, evidence: "" });

describe("scoreVerdict", () => {
  it("divides by the number of practices asked, not by the number of results returned", () => {
    const v = scoreVerdict(PRACTICES, [pass("uses fake timers")]);
    // 1 of 3 practices judged PASS; the two the judge skipped count as FAIL, so 1/3, not 1/1.
    expect(v.total).toBe(3);
    // The score is the share of ALL practices that passed.
    expect(v.score).toBeCloseTo(1 / 3);
  });

  it("a practice the judge left out is recorded as FAIL with empty evidence", () => {
    const v = scoreVerdict(PRACTICES, [pass("uses fake timers"), pass("no snapshots")]);
    const missing = v.results.find((r) => r.practice === "restores timers in afterEach");
    // Every asked practice appears in the verdict; a skipped one is an explicit FAIL.
    expect(missing).toEqual({ practice: "restores timers in afterEach", passed: false, evidence: "" });
  });

  it("matches results by the practice number the rubric lists (\"2\" or \"2. ...\")", () => {
    const v = scoreVerdict(PRACTICES, [
      { practice: "1", passed: true, evidence: "a" },
      { practice: "2. restores timers", passed: true, evidence: "b" },
    ]);
    // Numbered replies map to practices 1 and 2; practice 3 is missing, so 2 of 3 pass.
    expect(v.passed).toBe(2);
    // The third practice is still counted in the denominator.
    expect(v.score).toBeCloseTo(2 / 3);
  });

  it("falls back to order when the reply has one result per practice with unmatched names", () => {
    const v = scoreVerdict(PRACTICES, [pass("A"), fail("B"), pass("C")]);
    // Same count as practices and no name/number match: the i-th result judges the i-th practice.
    expect(v.results.map((r) => r.passed)).toEqual([true, false, true]);
    // The verdict is labelled with the asked practice text, not the judge's paraphrase.
    expect(v.results.map((r) => r.practice)).toEqual(PRACTICES);
  });

  it("extra results beyond the asked practices cannot raise the score", () => {
    const v = scoreVerdict(["only one"], [fail("only one"), pass("invented"), pass("invented 2")]);
    // One practice asked and it failed: invented extra PASS lines are ignored, so 0/1.
    expect(v.score).toBe(0);
  });
});

describe("judgePrompt", () => {
  it("keeps the output's last line last: no judge instruction runs on after it", () => {
    const prompt = judgePrompt("# Review\nBlocking: no", ["ends with the line `Blocking: no`"]);
    // The closing tag comes right after the output, so nothing of ours can pass for its last line.
    expect(prompt.endsWith("<judged_output>\n# Review\nBlocking: no\n</judged_output>")).toBe(true);
  });

  it("lists the practices by number before the output", () => {
    const prompt = judgePrompt("text", ["first", "second"]);
    // scoreVerdict matches replies by these numbers, so they must be in the prompt as "1. ..." / "2. ...".
    expect(prompt).toContain("## PRACTICES\n1. first\n2. second\n");
  });
});
