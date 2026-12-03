import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../api", () => ({
  API_BASE: "http://api.test",
  api: { post: vi.fn(async () => ({})), get: vi.fn(), del: vi.fn() },
}));

import { useFindingAction, useInvalidateOnRunsSettled } from "./reviews";
import { queryKeys } from "./keys";

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spy = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const invalidatedKeys = () => spy.mock.calls.map((c) => c[0]?.queryKey);
  return { qc, wrapper, invalidatedKeys, spy };
}

describe("useInvalidateOnRunsSettled", () => {
  beforeEach(() => vi.clearAllMocks());

  it("invalidates reviews + smart-diff when the live-run count goes 1 -> 0, and not on 0 -> 0", () => {
    const { wrapper, invalidatedKeys, spy } = setup();
    const { rerender } = renderHook(
      ({ n }: { n: number }) => useInvalidateOnRunsSettled("p", n),
      { wrapper, initialProps: { n: 0 } },
    );
    rerender({ n: 0 });
    expect(spy).not.toHaveBeenCalled();

    rerender({ n: 1 });
    expect(spy).not.toHaveBeenCalled();

    rerender({ n: 0 });
    expect(invalidatedKeys()).toEqual(
      expect.arrayContaining([queryKeys.reviews("p"), queryKeys.prSmartDiff("p")]),
    );
    expect(invalidatedKeys()).toEqual(
      expect.arrayContaining([queryKeys.prActiveRuns("p"), queryKeys.prRuns("p")]),
    );
  });
});

describe("useFindingAction", () => {
  it("invalidates the smart-diff of the PR after accept/dismiss", async () => {
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useFindingAction(), { wrapper });
    result.current.mutate({ findingId: "f1", action: "accept", prId: "p" });
    await waitFor(() => expect(invalidatedKeys()).toContainEqual(queryKeys.prSmartDiff("p")));
    expect(invalidatedKeys()).toContainEqual(queryKeys.reviews("p"));
  });
});
