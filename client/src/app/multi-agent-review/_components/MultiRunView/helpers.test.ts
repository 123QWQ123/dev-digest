import { describe, expect, it } from "vitest";
import { formatColumnTokens, learnStateFor } from "./helpers";

describe("formatColumnTokens (AC-21, AC-25: actual tokens per agent)", () => {
  it("sums input and output tokens in compact form", () => {
    // Expected: 8 000 in + 200 out = 8 200 tokens → "8.2K".
    expect(formatColumnTokens(8_000, 200)).toBe("8.2K");
  });

  it("counts a known side when the other side is unknown", () => {
    // Expected: only the input count is known → it alone is shown.
    expect(formatColumnTokens(950, null)).toBe("950");
  });

  it("shows a dash when both sides are unknown (never 0)", () => {
    // Expected: unknown tokens render "—", not "0", like unknown cost.
    expect(formatColumnTokens(null, null)).toBe("—");
  });
});

describe("learnStateFor (AC-38: Learn button state per card)", () => {
  const idle = { isSuccess: false, isPending: false, isError: false, variables: undefined };
  const notLearned = { id: "f-1", learned_memory_id: null };

  it("is learned when the server already has a memory record", () => {
    // Expected: a stored record wins regardless of the mutation.
    expect(learnStateFor({ id: "f-1", learned_memory_id: "m-1" }, idle)).toEqual({
      learned: true,
      pending: false,
      error: false,
    });
  });

  it("reflects the mutation only for the finding it was sent for", () => {
    const pendingF1 = { ...idle, isPending: true, variables: "f-1" };
    // Expected: the card being learned is pending, another card is untouched.
    expect(learnStateFor(notLearned, pendingF1).pending).toBe(true);
    expect(learnStateFor({ id: "f-2", learned_memory_id: null }, pendingF1).pending).toBe(false);
  });

  it("marks a successful Learn as learned and a failed one as an error", () => {
    // Expected: success → learned before the refetch lands; failure → error, still learnable.
    expect(learnStateFor(notLearned, { ...idle, isSuccess: true, variables: "f-1" }).learned).toBe(true);
    expect(learnStateFor(notLearned, { ...idle, isError: true, variables: "f-1" })).toEqual({
      learned: false,
      pending: false,
      error: true,
    });
  });
});
