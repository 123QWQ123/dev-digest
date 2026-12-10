import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PrDetail } from "@devdigest/shared";

const get = vi.fn();
const post = vi.fn();
vi.mock("../api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { usePullDetail } from "./core";

const detail = (head_sha: string) => ({ id: "p1", head_sha }) as unknown as PrDetail;

describe("usePullDetail", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it("AC-15: a changed list head SHA refetches the detail once and never POSTs a brief", async () => {
    get.mockResolvedValueOnce(detail("aaa")).mockResolvedValue(detail("bbb"));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result, rerender } = renderHook(({ sha }) => usePullDetail("p1", { expectedHeadSha: sha }), {
      wrapper,
      initialProps: { sha: "aaa" },
    });
    await waitFor(() => expect(result.current.data?.head_sha).toBe("aaa"));
    expect(get).toHaveBeenCalledTimes(1);

    rerender({ sha: "bbb" });
    await waitFor(() => expect(result.current.data?.head_sha).toBe("bbb"));
    expect(get).toHaveBeenCalledTimes(2);
    expect(post).not.toHaveBeenCalled();
  });

  it("AC-15: a detail that never catches up is not refetched in a loop", async () => {
    get.mockResolvedValue(detail("aaa"));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePullDetail("p1", { expectedHeadSha: "zzz" }), { wrapper });
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 50));
    expect(get).toHaveBeenCalledTimes(2);
    expect(result.current.data?.head_sha).toBe("aaa");
  });
});
