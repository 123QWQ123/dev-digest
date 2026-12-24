import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Agent } from "@devdigest/shared";
import messages from "../../../../messages/en/agents.json";
import common from "../../../../messages/en/common.json";
import stats from "../../../../messages/en/stats.json";
import { ToastProvider } from "@/lib/toast";

const nav = vi.hoisted(() => ({ search: "", push: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "a1" }),
  usePathname: () => "/agents/a1",
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import AgentEditorPage from "./page";

const agent = (id: string, name: string): Agent => ({
  id,
  name,
  description: "d",
  provider: "openai",
  model: "gpt-4.1",
  system_prompt: "p",
  output_schema: null,
  strategy: "single-pass",
  ci_fail_on: "critical",
  repo_intel: true,
  enabled: true,
  version: 1,
});
const FIRST = agent("a1", "Security Reviewer");
const SECOND = agent("a2", "Style Reviewer");

beforeEach(() => {
  nav.push.mockClear();
  nav.replace.mockClear();
  vi.stubGlobal("fetch", async (url: string) => {
    const { pathname } = new URL(url);
    if (pathname === "/agents") return new Response(JSON.stringify([FIRST, SECOND]));
    if (pathname === "/agents/a1") return new Response(JSON.stringify(FIRST));
    // the Stats tab stays in its loading state: its numbers play no part here
    if (pathname.startsWith("/agents/a1/stats")) return new Promise<Response>(() => {});
    if (pathname === "/token-count") return new Response(JSON.stringify({ tokens: 1 }));
    return new Response("[]");
  });
});
afterEach(() => vi.unstubAllGlobals());

const renderPage = (search: string) => {
  nav.search = search;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="en" messages={{ agents: messages, common, stats }}>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <AgentEditorPage />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
};

describe("Agent editor page", () => {
  it("AC-1: choosing another agent in the list keeps the stats period", async () => {
    const user = userEvent.setup();
    renderPage("tab=config&period=7");

    await user.click(await screen.findByText("Style Reviewer"));

    // AC-1: the picked period stays while moving between agents, and so does the tab
    expect(nav.push).toHaveBeenCalledWith("/agents/a2?tab=config&period=7");
  });

  it("AC-1: choosing another tab keeps the stats period", async () => {
    const user = userEvent.setup();
    renderPage("tab=stats&period=7");

    await user.click(await screen.findByRole("button", { name: messages.editor.tabs.config }));

    // AC-1: the tab changes in the URL and the picked period stays with it
    expect(nav.replace).toHaveBeenCalledWith("/agents/a1?tab=config&period=7");
  });
});
