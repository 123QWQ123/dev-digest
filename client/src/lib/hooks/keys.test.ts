import { describe, it, expect } from "vitest";
import { queryKeys } from "./keys";

/* The cache contract: a query and the mutation that invalidates it must build
   the SAME key. These literals are what the API hooks have always used. */
describe("queryKeys", () => {
  it("builds the established keys", () => {
    expect(queryKeys.repos()).toEqual(["repos"]);
    expect(queryKeys.pulls("r1")).toEqual(["pulls", "r1"]);
    expect(queryKeys.pull(42)).toEqual(["pull", 42]);
    expect(queryKeys.agent("a1")).toEqual(["agent", "a1"]);
    expect(queryKeys.providerModels("openai")).toEqual(["provider-models", "openai"]);
    expect(queryKeys.providerModels(undefined)).toEqual(["provider-models", undefined]);
    expect(queryKeys.providerModelsAll()).toEqual(["provider-models"]);
    expect(queryKeys.prActiveRuns("p1")).toEqual(["pr-active-runs", "p1"]);
    expect(queryKeys.prRuns("p1")).toEqual(["pr-runs", "p1"]);
    expect(queryKeys.reviews("p1")).toEqual(["reviews", "p1"]);
    expect(queryKeys.runTrace("run1")).toEqual(["run-trace", "run1"]);
    expect(queryKeys.skills()).toEqual(["skills"]);
    expect(queryKeys.skill("s1")).toEqual(["skill", "s1"]);
    expect(queryKeys.skillVersions("s1")).toEqual(["skill-versions", "s1"]);
    expect(queryKeys.agentSkills("a1")).toEqual(["agent-skills", "a1"]);
    expect(queryKeys.conventions("r1")).toEqual(["conventions", "r1"]);
    expect(queryKeys.prIntent("p1")).toEqual(["pr-intent", "p1"]);
    expect(queryKeys.prBlast("p1")).toEqual(["pr-blast", "p1"]);
    expect(queryKeys.prHistory("p1")).toEqual(["pr-history", "p1"]);
    expect(queryKeys.prSmartDiff("p1")).toEqual(["pr-smart-diff", "p1"]);
    expect(queryKeys.contextFilesAll("r1")).toEqual(["context-file", "r1"]);
    expect(queryKeys.contextFile("r1", "specs/a.md")).toEqual(["context-file", "r1", "specs/a.md"]);
    expect(queryKeys.contextSync("r1")).toEqual(["context-sync", "r1"]);
    expect(queryKeys.prBrief("p1")).toEqual(["pr-brief", "p1"]);
  });

  it("pins the project-context keys; the attachments prefix matches every owner", () => {
    expect(queryKeys.context("r1")).toEqual(["context", "r1"]);
    expect(queryKeys.contextFile("r1", "specs/a.md")).toEqual(["context-file", "r1", "specs/a.md"]);
    expect(queryKeys.contextAttachments("r1", "agent", "a1")).toEqual(["context-attachments", "r1", "agent", "a1"]);
    const prefix = queryKeys.contextAttachmentsAll("r1");
    expect(queryKeys.contextAttachments("r1", "skill", "s1").slice(0, prefix.length)).toEqual([...prefix]);
  });

  it("the all-agent-skills prefix matches every agent's link set", () => {
    const prefix = queryKeys.agentSkillsAll();
    expect(queryKeys.agentSkills("a1").slice(0, prefix.length)).toEqual([...prefix]);
  });

  it("the all-providers prefix matches every provider's key", () => {
    const prefix = queryKeys.providerModelsAll();
    expect(queryKeys.providerModels("anthropic").slice(0, prefix.length)).toEqual([...prefix]);
  });

  it("pins the eval keys; the prefixes match every agent's entry", () => {
    expect(queryKeys.evalCases("a1")).toEqual(["eval-cases", "a1"]);
    expect(queryKeys.evalRuns("a1")).toEqual(["eval-runs", "a1"]);
    expect(queryKeys.evalRun("e1")).toEqual(["eval-run", "e1"]);
    expect(queryKeys.evalDashboard("a1")).toEqual(["eval-dashboard", "a1"]);
    expect(queryKeys.evalOverview()).toEqual(["eval-overview"]);
    expect(queryKeys.evalCompare("e1", "e2")).toEqual(["eval-compare", "e1", "e2"]);
    expect(queryKeys.evalCasePreview("f1")).toEqual(["eval-case-preview", "f1"]);
    for (const [all, one] of [
      [queryKeys.evalCasesAll(), queryKeys.evalCases("a1")],
      [queryKeys.evalRunsAll(), queryKeys.evalRuns("a1")],
      [queryKeys.evalDashboardAll(), queryKeys.evalDashboard("a1")],
    ] as const) {
      expect(one.slice(0, all.length)).toEqual([...all]);
    }
  });
});
