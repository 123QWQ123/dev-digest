import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ContextAttachmentSet } from "@devdigest/shared";

const put = vi.fn();
vi.mock("../api", () => ({
  API_BASE: "http://api.test",
  api: { put: (...args: unknown[]) => put(...args), get: vi.fn() },
}));

import { useSetContextAttachments } from "./context";
import { queryKeys } from "./keys";

const setOf = (paths: string[]): ContextAttachmentSet => ({
  repo_id: "r1",
  owner: { kind: "agent", id: "a1", name: "A" },
  items: paths.map((path) => ({ path, tokens: 1, missing: false, type: "specs" })),
  total_tokens: paths.length,
  budget: 100,
  effective: [],
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe("useSetContextAttachments", () => {
  beforeEach(() => put.mockReset());

  it("R1-1: saves for one owner go out one at a time and a stale response never overwrites newer cache state", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const first = deferred<ContextAttachmentSet>();
    const second = deferred<ContextAttachmentSet>();
    put.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const key = queryKeys.contextAttachments("r1", "agent", "a1");
    const { result } = renderHook(() => useSetContextAttachments("r1", "agent", "a1"), { wrapper });

    act(() => {
      result.current.mutate({ paths: ["specs/a.md"], optimistic: setOf(["specs/a.md"]) });
      result.current.mutate({ paths: ["specs/a.md", "specs/b.md"], optimistic: setOf(["specs/a.md", "specs/b.md"]) });
    });
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    // The second save waits for the first.
    expect(put.mock.calls[0]![1]).toEqual({ paths: ["specs/a.md"] });

    await act(async () => first.resolve(setOf(["specs/a.md"])));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.calls[1]![1]).toEqual({ paths: ["specs/a.md", "specs/b.md"] });
    // The first (out-of-date) response did not clobber the newer optimistic state.
    expect(qc.getQueryData<ContextAttachmentSet>(key)?.items.map((i) => i.path)).toEqual(["specs/a.md", "specs/b.md"]);

    await act(async () => second.resolve(setOf(["specs/a.md", "specs/b.md"])));
    await waitFor(() =>
      expect(qc.getQueryData<ContextAttachmentSet>(key)?.items.map((i) => i.path)).toEqual(["specs/a.md", "specs/b.md"]),
    );
  });
});
