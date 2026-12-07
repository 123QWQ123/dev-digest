/** IntentCard — real React Query hooks; only the network boundary (fetch) is stubbed. */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PrIntent } from "@devdigest/shared";
import messages from "../../../../../../../../../../messages/en/prReview.json";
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

type Reply = { status: number; body: unknown } | "pending";
const json = (status: number, body: unknown) => ({ status, body });
const never = () => new Promise<Response>(() => {});

let getReply: Reply;
let postReplies: Reply[];
const posts: unknown[] = [];
const unexpected: string[] = [];

beforeEach(() => {
  posts.length = 0;
  unexpected.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      // Only the intent endpoint is expected; anything else is a bug in the card or its hooks.
      if (!url.endsWith("/pulls/p1/intent")) {
        unexpected.push(`${init?.method ?? "GET"} ${url}`);
        throw new Error(`unexpected request: ${url}`);
      }
      const isPost = init?.method === "POST";
      if (isPost) posts.push(init?.body ? JSON.parse(String(init.body)) : undefined);
      const reply = isPost ? (postReplies.shift() ?? "pending") : getReply;
      if (reply === "pending") return never();
      return new Response(JSON.stringify(reply.body), {
        status: reply.status,
        headers: { "content-type": "application/json" },
      });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  // fail loudly: apiFetch would otherwise turn a wrong URL into a generic network error
  expect(unexpected).toEqual([]);
});

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
        <IntentCard prId="p1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("IntentCard", () => {
  it("shows a skeleton while the intent loads", () => {
    getReply = "pending";
    postReplies = [];
    renderCard();
    // the card region is marked busy (skeleton), with no actions until the intent is known
    expect(screen.getByText("Intent").closest("section")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("first open with no intent derives it automatically, exactly once, and shows the result", async () => {
    getReply = json(200, null);
    postReplies = [json(200, INTENT)];
    renderCard();
    expect(await screen.findByText("Adds retries to the job runner")).toBeInTheDocument();
    expect(posts).toEqual([{}]);
  });

  it("shows the deriving state while the automatic derive runs", async () => {
    getReply = json(200, null);
    postReplies = ["pending"];
    renderCard();
    expect(await screen.findByText("Deriving intent…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deriving…" })).toBeDisabled();
  });

  it("stale intent: lists, chips, stale badge; never auto-derived; Re-derive sends force", async () => {
    const user = userEvent.setup();
    getReply = json(200, { ...INTENT, stale: true });
    postReplies = [json(200, INTENT)];
    renderCard();
    expect(await screen.findByText("Adds retries to the job runner")).toBeInTheDocument();
    expect(screen.getByText("retry loop")).toBeInTheDocument();
    expect(screen.getByText("logging cleanup")).toBeInTheDocument();
    expect(screen.getByText("issue #12")).toBeInTheDocument();
    expect(screen.getByText(/plan docs\/plans\/x\.md · unresolved/)).toBeInTheDocument();
    expect(screen.getByText(/Stale/)).toBeInTheDocument();
    expect(posts).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Re-derive" }));
    await waitFor(() => expect(posts).toEqual([{ force: true }]));
  });

  it("a load error does not auto-derive", async () => {
    getReply = json(500, { error: { code: "internal_error", message: "boom" } });
    postReplies = [];
    renderCard();
    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(posts).toEqual([]);
  });

  it("failed automatic derive is not retried; Derive retries manually with an empty body", async () => {
    const user = userEvent.setup();
    getReply = json(200, null);
    postReplies = [json(502, { error: { code: "external_service_error", message: "provider down" } }), "pending"];
    renderCard();
    expect(await screen.findByRole("alert")).toHaveTextContent("provider down");
    expect(screen.getByText("Intent not derived yet")).toBeInTheDocument();
    expect(posts).toEqual([{}]);
    await user.click(screen.getByRole("button", { name: "Derive intent" }));
    await waitFor(() => expect(posts).toEqual([{}, {}]));
  });

  it("missing provider key shows the Settings hint with a link", async () => {
    getReply = json(200, null);
    postReplies = [
      json(422, { error: { code: "llm_key_missing", message: "No API key", details: { provider: "openrouter" } } }),
    ];
    renderCard();
    expect(await screen.findByText(/Add a openrouter key in Settings/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open API keys" })).toHaveAttribute("href", "/settings/api-keys");
  });
});
