import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { PrIntent } from "@devdigest/shared";
import messages from "../../../../../../../../../../messages/en/prReview.json";
import { ApiError } from "@/lib/api-error";

const state = vi.hoisted(() => ({
  query: { data: undefined, isLoading: false, isError: false } as {
    data: unknown;
    isLoading: boolean;
    isError: boolean;
  },
  derive: { isPending: false, error: null } as { isPending: boolean; error: Error | null },
}));
const mutate = vi.fn();
vi.mock("@/lib/hooks/intent", () => ({
  usePrIntent: () => ({ ...state.query, refetch: vi.fn() }),
  useDeriveIntent: () => ({ mutate, ...state.derive }),
}));

import { IntentCard } from "./IntentCard";

const INTENT: PrIntent = {
  pr_id: "p1",
  intent: "Adds retries to the job runner",
  in_scope: ["retry loop"],
  out_of_scope: ["logging cleanup"],
  head_sha: "sha1",
  derived_at: "2026-12-03T00:00:00Z",
  confidence: "high",
  sources: [
    { kind: "title", ref: null, chars: 10, tokens: 3, status: "used" },
    { kind: "description", ref: null, chars: 100, tokens: 20, status: "used" },
    { kind: "issue", ref: "#12", chars: 50, tokens: 10, status: "used" },
    { kind: "plan", ref: "docs/plans/x.md", chars: 0, tokens: 0, status: "unresolved" },
  ],
  provider: "openrouter",
  model: "deepseek/deepseek-v4-flash",
  stale: false,
};

afterEach(() => {
  cleanup();
  mutate.mockReset();
  state.query = { data: undefined, isLoading: false, isError: false };
  state.derive = { isPending: false, error: null };
});

function renderCard() {
  render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      <IntentCard prId="p1" />
    </NextIntlClientProvider>,
  );
}

describe("IntentCard", () => {
  it("shows a skeleton while loading", () => {
    state.query = { data: undefined, isLoading: true, isError: false };
    renderCard();
    expect(screen.getByText("Intent")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("first open with no intent derives it automatically, exactly once", () => {
    state.query = { data: null, isLoading: false, isError: false };
    const { rerender } = render(
      <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
        <IntentCard prId="p1" />
      </NextIntlClientProvider>,
    );
    rerender(
      <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
        <IntentCard prId="p1" />
      </NextIntlClientProvider>,
    );
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({});
  });

  it("shows the deriving state while the automatic derive runs", () => {
    state.query = { data: null, isLoading: false, isError: false };
    state.derive = { isPending: true, error: null };
    renderCard();
    expect(screen.getByText("Deriving intent…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deriving…" })).toBeDisabled();
  });

  it("does not auto-derive while loading, on a load error, or when an intent exists (even stale)", () => {
    state.query = { data: undefined, isLoading: true, isError: false };
    renderCard();
    cleanup();
    state.query = { data: undefined, isLoading: false, isError: true };
    renderCard();
    cleanup();
    state.query = { data: { ...INTENT, stale: true }, isLoading: false, isError: false };
    renderCard();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("after a failed automatic derive the Derive button retries manually with an empty body", async () => {
    const user = userEvent.setup();
    state.query = { data: null, isLoading: false, isError: false };
    state.derive = { isPending: false, error: new ApiError("provider down", 502, "external_service", {}) };
    renderCard();
    expect(mutate).toHaveBeenCalledTimes(1); // the one automatic attempt
    expect(screen.getByText("Intent not derived yet")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("provider down");
    await user.click(screen.getByRole("button", { name: "Derive intent" }));
    expect(mutate).toHaveBeenCalledTimes(2);
    expect(mutate).toHaveBeenLastCalledWith({});
  });

  it("loaded + stale: shows scope lists, chips, stale badge and re-derives with force", async () => {
    const user = userEvent.setup();
    state.query = { data: { ...INTENT, stale: true }, isLoading: false, isError: false };
    renderCard();
    expect(screen.getByText("Adds retries to the job runner")).toBeInTheDocument();
    expect(screen.getByText("retry loop")).toBeInTheDocument();
    expect(screen.getByText("logging cleanup")).toBeInTheDocument();
    expect(screen.getByText("issue #12")).toBeInTheDocument();
    expect(screen.getByText(/plan docs\/plans\/x\.md · unresolved/)).toBeInTheDocument();
    expect(screen.getByText(/Stale/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Re-derive" }));
    expect(mutate).toHaveBeenCalledWith({ force: true });
  });

  it("missing provider key shows the Settings hint with a link", () => {
    state.query = { data: null, isLoading: false, isError: false };
    state.derive = {
      isPending: false,
      error: new ApiError("No API key", 422, "llm_key_missing", { provider: "openrouter" }),
    };
    renderCard();
    expect(screen.getByText(/Add a openrouter key in Settings/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open API keys" })).toHaveAttribute("href", "/settings/api-keys");
  });
});
