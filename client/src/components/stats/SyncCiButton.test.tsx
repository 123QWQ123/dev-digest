import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import messages from "../../../messages/en/stats.json";
import { SyncCiButton } from "./SyncCiButton";

const FAILED = "Could not sync CI runs. Try again.";

const renderButton = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={{ stats: messages }}>
        <SyncCiButton />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

const refreshResult = (unreachable: string[]) =>
  new Response(JSON.stringify({ ingested: 3, skipped: 0, unreachable }));

afterEach(() => vi.unstubAllGlobals());

describe("SyncCiButton", () => {
  it("AC-22: disabled while pending, then announces the imported runs", async () => {
    let answer!: (r: Response) => void;
    const fetchStub = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal("fetch", fetchStub);
    const user = userEvent.setup();
    renderButton();
    const button = screen.getByRole("button", { name: "Sync CI" });

    await user.click(button);
    await user.click(button);

    // AC-22: a sync in progress cannot be started again
    expect(button).toBeDisabled();
    // the second press must not reach the API
    expect(fetchStub).toHaveBeenCalledTimes(1);

    answer(refreshResult([]));

    // AC-22: the result is announced politely
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("CI runs synced: 3 new"));
    // nothing failed, so there is no alert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    ["a rejected request", () => Promise.resolve(new Response("{}", { status: 500 }))],
    ["an unreachable repo", () => Promise.resolve(refreshResult(["acme/api"]))],
  ])("AC-23: %s → alert text", async (_name, respond) => {
    vi.stubGlobal("fetch", respond);
    const user = userEvent.setup();
    renderButton();

    await user.click(screen.getByRole("button", { name: "Sync CI" }));

    // AC-23: the failure is announced as an alert
    expect(await screen.findByRole("alert")).toHaveTextContent(FAILED);
    // a failed sync must not also claim that runs were synced
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
