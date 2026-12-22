import { describe, expect, it } from "vitest";
import { provenanceParts } from "./helpers";

const SHA = "0123456789abcdef".repeat(4);

describe("provenanceParts (CI run provenance, PDF L07 p.24)", () => {
  it("lists runner, Node, manifest and commit with short hashes", () => {
    const parts = provenanceParts({
      runner_version: "2",
      node_version: "v22.11.0",
      manifest_sha: SHA,
      head_sha: "abcdef1234567890",
    });
    // Expected: each known item once, in a fixed order, hashes cut to 7 characters.
    expect(parts).toEqual([
      { key: "runner", value: "2" },
      { key: "node", value: "v22.11.0" },
      { key: "manifest", value: "0123456" },
      { key: "commit", value: "abcdef1" },
    ]);
  });

  it("skips what an older run did not report", () => {
    // Expected: a run stored before provenance existed shows only its commit.
    expect(
      provenanceParts({ runner_version: null, node_version: null, manifest_sha: null, head_sha: "abcdef1234567890" }),
    ).toEqual([{ key: "commit", value: "abcdef1" }]);
  });
});
