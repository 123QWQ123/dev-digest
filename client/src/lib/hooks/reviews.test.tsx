import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../api", () => ({
  API_BASE: "http://api.test",
  api: { post: vi.fn(async () => ({})), get: vi.fn(), del: vi.fn() },
}));

import { useFindingAction, useInvalidateOnRunsSettled, useRunEvents } from "./reviews";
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

/** Minimal EventSource double: the test drives frames, errors and the browser's readyState. */
class FakeEventSource {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readyState = FakeEventSource.OPEN;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  private listeners = new Map<string, ((ev: MessageEvent) => void)[]>();
  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(kind: string, fn: (ev: MessageEvent) => void) {
    this.listeners.set(kind, [...(this.listeners.get(kind) ?? []), fn]);
  }
  /** How many times the hook called close(). */
  closed = 0;
  close() {
    this.closed += 1;
    this.readyState = FakeEventSource.CLOSED;
  }
  emit(kind: string, data: unknown) {
    const ev = new MessageEvent(kind, { data: JSON.stringify(data) });
    for (const fn of this.listeners.get(kind) ?? []) fn(ev);
  }
  fail(readyState: number) {
    this.readyState = readyState;
    this.onerror?.();
  }
}

const ev = (seq: number) => ({ runId: "r1", seq, kind: "info", msg: `line ${seq}`, t: "10:00:00" });

describe("useRunEvents (Live Log replay after reconnect)", () => {
  beforeEach(() => {
    FakeEventSource.instances = [];
    vi.stubGlobal("EventSource", FakeEventSource);
  });

  it("keeps the stream open while the browser reconnects and drops replayed duplicates", () => {
    const { result } = renderHook(() => useRunEvents(["r1"]));
    const es = FakeEventSource.instances[0]!;
    act(() => {
      es.emit("info", ev(1));
      es.emit("info", ev(2));
      es.fail(FakeEventSource.CONNECTING);
    });
    // Expected: a network drop is not the end — the hook does not close the source, the browser reconnects it.
    expect(es.closed).toBe(0);
    expect(result.current.running).toBe(true);

    act(() => {
      es.emit("info", ev(2));
      es.emit("info", ev(3));
    });
    // Expected: each event once, in order — seq 2 replayed after the reconnect is not shown twice.
    expect(result.current.events.map((e) => e.seq)).toEqual([1, 2, 3]);
  });

  it("closes the source and stops running on the server's end frame", () => {
    const { result } = renderHook(() => useRunEvents(["r1"]));
    const es = FakeEventSource.instances[0]!;
    act(() => es.emit("end", {}));
    // Expected: a finished run is closed by the client, so the browser does not reconnect to it.
    expect(es.readyState).toBe(FakeEventSource.CLOSED);
    expect(result.current.running).toBe(false);
  });

  it("stops running when the browser gives up on the connection", () => {
    const { result } = renderHook(() => useRunEvents(["r1"]));
    act(() => FakeEventSource.instances[0]!.fail(FakeEventSource.CLOSED));
    // Expected: a closed source (e.g. an HTTP error) will not reconnect, so the stream is over.
    expect(result.current.running).toBe(false);
  });
});
