/** BlastRadiusCard — real React Query hooks; only the network boundary (fetch) is stubbed. */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BlastRadiusReport, PrHistoryReport } from "@devdigest/shared";
import messages from "../../../../../../../../../../messages/en/blast.json";
import { BlastRadiusCard } from "./BlastRadiusCard";

const REPORT: BlastRadiusReport = {
  changed_symbols: [{ name: "getContext", file: "src/ctx.ts", kind: "function" }],
  downstream: [
    {
      symbol: "getContext",
      file: "src/ctx.ts",
      callers: [
        { name: "listAgents", file: "src/a.ts", line: 23 },
        { name: "getRepo", file: "src/b.ts", line: 7 },
      ],
      endpoints_affected: ["GET /agents"],
      crons_affected: ["job:nightly"],
      truncated: true,
    },
  ],
  summary: "s",
  degraded: false,
  reason: null,
  indexed_sha: "idx123",
  stats: { symbols: 1, callers: 2, endpoints: 1, crons: 1, files: 1 },
  limits: { max_callers_per_symbol: 17, depth: 1 },
};

const HISTORY: PrHistoryReport = {
  history: [
    { pr_number: 4, title: "Earlier change", merged_at: "2026-11-01T10:00:00Z", author: "ann", files_overlap: ["src/ctx.ts"], notes: "" },
  ],
  status: "ok",
  reason: null,
  files_considered: 1,
  files_total: 1,
};

type Reply = { status: number; body: unknown } | "pending";
const json = (status: number, body: unknown): Reply => ({ status, body });

let blast: Reply;
let history: Reply;
let indexUpdatedAt: string;
let resynced: boolean;
const unexpected: string[] = [];

beforeEach(() => {
  unexpected.length = 0;
  resynced = false;
  indexUpdatedAt = "t1";
  history = json(200, HISTORY);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      let reply: Reply;
      if (url.endsWith("/pulls/p1/blast")) reply = blast;
      else if (url.endsWith("/pulls/p1/history")) reply = history;
      else if (url.endsWith("/repos/r1/index-state")) reply = json(200, { status: "partial", updatedAt: indexUpdatedAt });
      else if (url.endsWith("/repos/r1/resync") && init?.method === "POST") {
        resynced = true;
        indexUpdatedAt = "t2";
        blast = json(200, REPORT);
        reply = json(202, { status: "accepted" });
      } else {
        unexpected.push(`${init?.method ?? "GET"} ${url}`);
        throw new Error(`unexpected request: ${url}`);
      }
      if (reply === "pending") return new Promise<Response>(() => {});
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "content-type": "application/json" } });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  expect(unexpected).toEqual([]);
});

function renderCard(repoFullName: string | null = "acme/api") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={{ blast: messages }}>
        <BlastRadiusCard prId="p1" repoId="r1" repoFullName={repoFullName} headSha="head999" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("BlastRadiusCard", () => {
  it("shows a skeleton while loading", () => {
    blast = "pending";
    renderCard();
    expect(screen.getByText("Blast radius").closest("section")).toHaveAttribute("aria-busy", "true");
  });

  it("an error offers Retry, which refetches", async () => {
    const user = userEvent.setup();
    blast = json(500, { error: { code: "internal_error", message: "boom" } });
    renderCard();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the blast radius.");
    blast = json(200, REPORT);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("button", { name: /getContext/ })).toBeInTheDocument();
  });

  it("full report: stats, collapsible tree, exact GitHub links, separate endpoint/cron chips, limit from the response", async () => {
    const user = userEvent.setup();
    blast = json(200, REPORT);
    renderCard();
    const head = await screen.findByRole("button", { name: /getContext/ });
    const stats = screen.getByText("symbols").closest("dl");
    expect(stats?.textContent).toBe("1symbols2callers1endpoints1cron/jobs");

    expect(head).toHaveAttribute("aria-expanded", "true");
    const link = screen.getByRole("link", { name: "src/a.ts:23" });
    expect(link).toHaveAttribute("href", "https://github.com/acme/api/blob/idx123/src/a.ts#L23");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByText("listAgents")).toBeInTheDocument();
    expect(screen.getByText("GET /agents")).toBeInTheDocument();
    expect(screen.getByText("job:nightly")).toBeInTheDocument();
    expect(screen.getByText("Showing the top 17 callers.")).toBeInTheDocument();

    await user.click(head);
    expect(head).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "src/a.ts:23" })).not.toBeInTheDocument();
  });

  it("links fall back to the head sha when the report has no indexed sha", async () => {
    blast = json(200, { ...REPORT, indexed_sha: null });
    renderCard();
    expect(await screen.findByRole("link", { name: "src/b.ts:7" })).toHaveAttribute(
      "href",
      "https://github.com/acme/api/blob/head999/src/b.ts#L7",
    );
  });

  it("Graph view switches on aria-pressed and draws caller links", async () => {
    const user = userEvent.setup();
    blast = json(200, REPORT);
    renderCard();
    await screen.findByRole("button", { name: /getContext/ });
    expect(screen.getByRole("button", { name: "tree" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "graph" }));
    expect(screen.getByRole("button", { name: "graph" })).toHaveAttribute("aria-pressed", "true");
    const svg = screen.getByRole("img", { name: "Blast radius graph" });
    expect(within(svg).getAllByText("listAgents")[0]?.closest("a")).toHaveAttribute(
      "href",
      "https://github.com/acme/api/blob/idx123/src/a.ts#L23",
    );
    expect(screen.getByText("Cron job")).toBeInTheDocument();
  });

  it("no symbols and no callers have their own texts", async () => {
    blast = json(200, { ...REPORT, changed_symbols: [], downstream: [], stats: { symbols: 0, callers: 0, endpoints: 0, crons: 0, files: 1 } });
    const first = renderCard();
    expect(await screen.findByText("No indexed symbols changed in this PR.")).toBeInTheDocument();
    first.unmount();

    blast = json(200, { ...REPORT, downstream: [], stats: { symbols: 3, callers: 0, endpoints: 0, crons: 0, files: 1 } });
    renderCard();
    expect(await screen.findByText("3 changed symbol(s), no downstream callers found.")).toBeInTheDocument();
  });

  it("partial index: badge with reason; Resync restarts and the badge disappears after the refresh", async () => {
    const user = userEvent.setup();
    blast = json(200, { ...REPORT, degraded: true, reason: "index_partial" });
    renderCard();
    expect(await screen.findByText(/Partial data · The index is incomplete\./)).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Resync" }));
    await waitFor(() => expect(resynced).toBe(true));
    await waitFor(() => expect(screen.queryByText(/Partial data/)).not.toBeInTheDocument());
  });

  it("flag_off shows the hint and no Resync button", async () => {
    blast = json(200, { ...REPORT, degraded: true, reason: "flag_off" });
    renderCard();
    expect(await screen.findByText("Set REPO_INTEL_ENABLED=true on the server to enable it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Resync" })).not.toBeInTheDocument();
  });

  it("Prior PRs: collapsed and not fetched until opened; lists merged PRs with a GitHub link", async () => {
    const user = userEvent.setup();
    blast = json(200, REPORT);
    renderCard();
    const toggle = await screen.findByRole("button", { name: "Prior PRs touching these files" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).endsWith("/history"))).toBe(false);
    await user.click(toggle);
    expect(await screen.findByRole("link", { name: "#4 Earlier change" })).toHaveAttribute("href", "https://github.com/acme/api/pull/4");
    expect(screen.getByText(/ann · 2026-11-01 · 1 shared file/)).toBeInTheDocument();
  });

  it("Prior PRs: no_token links to settings; a failure stays inside the block", async () => {
    const user = userEvent.setup();
    blast = json(200, REPORT);
    history = json(200, { ...HISTORY, history: [], status: "unavailable", reason: "no_token" });
    renderCard();
    await user.click(await screen.findByRole("button", { name: "Prior PRs touching these files" }));
    expect(await screen.findByRole("link", { name: "Open API keys" })).toHaveAttribute("href", "/settings/api-keys");
    cleanup();

    history = json(500, { error: { code: "internal_error", message: "boom" } });
    renderCard();
    await user.click(await screen.findByRole("button", { name: "Prior PRs touching these files" }));
    expect(await screen.findByText("Couldn't load prior PRs.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /getContext/ })).toBeInTheDocument();
  });
});
