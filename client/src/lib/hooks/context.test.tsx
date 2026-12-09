import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ContextAttachmentSet } from "@devdigest/shared";

const put = vi.fn();
const get = vi.fn();
vi.mock("../api", () => ({
  API_BASE: "http://api.test",
  api: { put: (...args: unknown[]) => put(...args), get: (...args: unknown[]) => get(...args) },
}));

import { useContextAttachments, useSetContextAttachments } from "./context";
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
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((r, j) => {
    resolve = r;
    reject = j;
  });
  return { promise, resolve, reject };
}

describe("useSetContextAttachments", () => {
  beforeEach(() => {
    put.mockReset();
    get.mockReset();
  });

  const setup = (initial: ContextAttachmentSet) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const key = queryKeys.contextAttachments("r1", "agent", "a1");
    qc.setQueryData(key, initial);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const hook = renderHook(
      () => ({ save: useSetContextAttachments("r1", "agent", "a1"), view: useContextAttachments("r1", "agent", "a1") }),
      { wrapper },
    );
    const paths = () => qc.getQueryData<ContextAttachmentSet>(key)?.items.map((i) => i.path);
    return { qc, hook, paths };
  };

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

  it("R2-2: an older save's success does not refetch the owner's entry while a newer save is pending", async () => {
    const { hook, paths } = setup(setOf([]));
    const first = deferred<ContextAttachmentSet>();
    const second = deferred<ContextAttachmentSet>();
    put.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    get.mockResolvedValue(setOf(["specs/a.md"])); // what a refetch would return: the older set

    act(() => {
      hook.result.current.save.mutate({ paths: ["specs/a.md"], optimistic: setOf(["specs/a.md"]) });
      hook.result.current.save.mutate({ paths: ["specs/a.md", "specs/b.md"], optimistic: setOf(["specs/a.md", "specs/b.md"]) });
    });
    await act(async () => first.resolve(setOf(["specs/a.md"])));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(get).not.toHaveBeenCalled();
    expect(paths()).toEqual(["specs/a.md", "specs/b.md"]);

    await act(async () => second.resolve(setOf(["specs/a.md", "specs/b.md"])));
    await waitFor(() => expect(get).toHaveBeenCalled()); // the last save does refresh
  });

  it("R2-3: when two queued saves both fail the cache shows the set the server returns", async () => {
    const { hook, paths } = setup(setOf(["specs/orig.md"]));
    const first = deferred<ContextAttachmentSet>();
    const second = deferred<ContextAttachmentSet>();
    put.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    get.mockResolvedValue(setOf(["specs/server.md"]));

    act(() => {
      hook.result.current.save.mutate({ paths: ["specs/a.md"], optimistic: setOf(["specs/a.md"]) });
      hook.result.current.save.mutate({ paths: ["specs/b.md"], optimistic: setOf(["specs/b.md"]) });
    });
    await waitFor(() => expect(paths()).toEqual(["specs/b.md"]));
    await act(async () => first.reject(new Error("boom A")));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    // The first failure neither restores a snapshot nor refetches: a newer save is pending.
    expect(paths()).toEqual(["specs/b.md"]);
    expect(get).not.toHaveBeenCalled();
    await act(async () => second.reject(new Error("boom B")));
    await waitFor(() => expect(hook.result.current.save.isError).toBe(true));
    await waitFor(() => expect(paths()).toEqual(["specs/server.md"]));
  });

  it("R3-2: a failed save for repo A never touches repo B's cache entry", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const keyA = queryKeys.contextAttachments("rA", "agent", "a1");
    const keyB = queryKeys.contextAttachments("rB", "agent", "a1");
    qc.setQueryData(keyA, setOf(["specs/a-orig.md"]));
    qc.setQueryData(keyB, setOf(["specs/b-orig.md"]));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const first = deferred<ContextAttachmentSet>();
    put.mockReturnValueOnce(first.promise);
    get.mockResolvedValue(setOf(["specs/a-server.md"]));
    const { result, rerender } = renderHook(({ repo }: { repo: string }) => useSetContextAttachments(repo, "agent", "a1"), {
      wrapper,
      initialProps: { repo: "rA" },
    });

    act(() => {
      result.current.mutate({ paths: ["specs/a-new.md"], optimistic: setOf(["specs/a-new.md"]) });
    });
    // The user switches to repo B while A's save is in flight.
    rerender({ repo: "rB" });
    await act(async () => first.reject(new Error("boom")));
    // Repo A's own entry is the one marked for a server refetch; B's is left alone.
    await waitFor(() => expect(qc.getQueryState(keyA)?.isInvalidated).toBe(true));
    expect(qc.getQueryState(keyB)?.isInvalidated).toBe(false);
    const read = (k: typeof keyA) => qc.getQueryData<ContextAttachmentSet>(k)?.items.map((i) => i.path);
    expect(read(keyB)).toEqual(["specs/b-orig.md"]);
    expect(read(keyA)).not.toEqual(["specs/b-orig.md"]);
  });
});
