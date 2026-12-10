import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PrBriefRecord } from "@devdigest/shared";
import { ApiError } from "../api-error";

const post = vi.fn();
const get = vi.fn();
vi.mock("../api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { useGenerateBrief, usePrBrief, WAIT_POLL_MS, WAIT_TIMEOUT_MS } from "./brief";
import { queryKeys } from "./keys";

const brief = (generated_at: string, summary = "s"): PrBriefRecord =>
  ({ pr_id: "p1", generated_at, summary, head_sha: "abc1234" }) as unknown as PrBriefRecord;

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => ({ gen: useGenerateBrief("p1", "r1"), stored: usePrBrief("p1") }), { wrapper });
  return { qc, hook, invalidate };
}

describe("brief hooks", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    post.mockReset();
    get.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("AC-25: a successful POST replaces the cached brief and refreshes the PR list", async () => {
    get.mockResolvedValue(brief("2026-12-10T10:00:00Z", "old"));
    post.mockResolvedValue(brief("2026-12-10T11:00:00Z", "new"));
    const { hook, qc, invalidate } = setup();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(hook.result.current.stored.data?.summary).toBe("old");

    await act(async () => {
      hook.result.current.gen.generate();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(qc.getQueryData<PrBriefRecord>(queryKeys.prBrief("p1"))?.summary).toBe("new");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.pulls("r1") });
  });

  it("AC-26: a non-409 failure leaves the cached brief untouched and exposes the error", async () => {
    get.mockResolvedValue(brief("2026-12-10T10:00:00Z", "old"));
    post.mockRejectedValue(new ApiError("boom", 502, "brief_generation_failed"));
    const { hook, qc } = setup();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      hook.result.current.gen.generate();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(hook.result.current.gen.error).toBeInstanceOf(ApiError);
    expect(hook.result.current.gen.isGenerating).toBe(false);
    expect(qc.getQueryData<PrBriefRecord>(queryKeys.prBrief("p1"))?.summary).toBe("old");
  });

  it("AC-48: 409 never resends the POST, polls GET until a newer generated_at appears, then shows it", async () => {
    get.mockResolvedValue(brief("2026-12-10T10:00:00Z", "old"));
    post.mockRejectedValue(new ApiError("busy", 409, "brief_in_progress"));
    const { hook } = setup();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      hook.result.current.gen.generate();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(hook.result.current.gen.isGenerating).toBe(true);
    expect(hook.result.current.gen.error).toBeNull();

    // Still the old brief on the next poll → still waiting.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WAIT_POLL_MS);
    });
    expect(hook.result.current.gen.isGenerating).toBe(true);

    // The other generation lands.
    get.mockResolvedValue(brief("2026-12-10T10:05:00Z", "fresh"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WAIT_POLL_MS + 10);
    });
    expect(hook.result.current.gen.isGenerating).toBe(false);
    expect(hook.result.current.stored.data?.summary).toBe("fresh");
    expect(post).toHaveBeenCalledTimes(1);

    // Polling has stopped.
    const calls = get.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WAIT_POLL_MS * 3);
    });
    expect(get.mock.calls.length).toBe(calls);
  });

  it("AC-48: no newer brief within 120 s → leaves the in-progress state and shows the stored one", async () => {
    get.mockResolvedValue(brief("2026-12-10T10:00:00Z", "old"));
    post.mockRejectedValue(new ApiError("busy", 409, "brief_in_progress"));
    const { hook } = setup();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      hook.result.current.gen.generate();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(hook.result.current.gen.isGenerating).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WAIT_TIMEOUT_MS + 1);
    });
    expect(hook.result.current.gen.isGenerating).toBe(false);
    expect(hook.result.current.stored.data?.summary).toBe("old");
    expect(post).toHaveBeenCalledTimes(1);
  });
});
