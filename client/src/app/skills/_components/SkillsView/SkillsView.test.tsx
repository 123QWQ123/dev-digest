import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Skill } from "@devdigest/shared";
import skillsMessages from "../../../../../messages/en/skills.json";
import common from "../../../../../messages/en/common.json";
import { ToastProvider } from "@/lib/toast";

const nav = vi.hoisted(() => ({ search: "", push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { SkillsView } from "./SkillsView";

const skill = (id: string, name: string): Skill => ({
  id,
  name,
  description: "d",
  type: "rubric",
  source: "manual",
  body: "b",
  enabled: true,
  version: 1,
});
const FIRST = skill("s1", "house-rules");
const SECOND = skill("s2", "api-rules");

beforeEach(() => {
  nav.push.mockClear();
  vi.stubGlobal("fetch", async (url: string) => {
    const { pathname } = new URL(url);
    if (pathname === "/skills") return new Response(JSON.stringify([FIRST, SECOND]));
    if (pathname === "/skills/s1") return new Response(JSON.stringify(FIRST));
    if (pathname === "/token-count") return new Response(JSON.stringify({ tokens: 1 }));
    return new Response("[]");
  });
});
afterEach(() => vi.unstubAllGlobals());

const renderView = (search: string) => {
  nav.search = search;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="en" messages={{ skills: skillsMessages, common }}>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <SkillsView selectedId="s1" />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
};

describe("SkillsView navigation", () => {
  it("AC-2: choosing another skill keeps the stats period", async () => {
    const user = userEvent.setup();
    renderView("tab=preview&period=7");

    await user.click(await screen.findByRole("button", { name: "api-rules" }));

    // AC-2: the picked period stays while moving between skills, and so does the tab
    expect(nav.push).toHaveBeenCalledWith("/skills/s2?tab=preview&period=7");
  });

  it("AC-2: choosing another tab keeps the stats period", async () => {
    const user = userEvent.setup();
    renderView("tab=config&period=7");

    await user.click(await screen.findByRole("button", { name: "Preview" }));

    // AC-2: leaving a tab must not reset the period picked for the Stats tab
    expect(nav.push).toHaveBeenCalledWith("/skills/s1?tab=preview&period=7");
  });
});
