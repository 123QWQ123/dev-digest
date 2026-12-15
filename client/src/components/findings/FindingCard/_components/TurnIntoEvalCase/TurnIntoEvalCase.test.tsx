import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import messages from "../../../../../../messages/en/eval.json";
import { ApiError } from "@/lib/api-error";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/lib/api", () => ({
  API_BASE: "http://api.test",
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { TurnIntoEvalCase } from "./TurnIntoEvalCase";

const PREVIEW = {
  name: "Hardcoded Stripe secret key",
  kind: "must_find",
  status: "confirmed",
  file: "src/config.ts",
  start_line: 11,
  end_line: 12,
  severity: "CRITICAL",
  category: "security",
  diff_excerpt: "+  stripeKey: 'sk_live_x'",
};

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="en" messages={{ eval: messages }}>
      <QueryClientProvider client={qc}>
        <TurnIntoEvalCase findingId="f1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("TurnIntoEvalCase", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });
  afterEach(cleanup);

  it("AC-4: shows the preview and saves nothing until 'Save case'", async () => {
    get.mockResolvedValue(PREVIEW);
    post.mockResolvedValue({ id: "c1" });
    const user = userEvent.setup();
    renderIt();
    expect(get).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));
    expect(await screen.findByText("Hardcoded Stripe secret key")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/findings/f1/eval-case/preview");
    expect(screen.getByText("Must find")).toBeInTheDocument();
    expect(screen.getByText("src/config.ts")).toBeInTheDocument();
    expect(screen.getByText("11–12")).toBeInTheDocument();
    expect(screen.getByText("CRITICAL · security")).toBeInTheDocument();
    expect(screen.getByText("+ stripeKey: 'sk_live_x'")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Save case" }));
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/findings/f1/eval-case");
    expect(await screen.findByText("Case saved to the agent's eval set.")).toBeInTheDocument();
  });

  it("AC-5: a server refusal is shown in an alert, Save stays disabled, Retry reloads", async () => {
    get.mockRejectedValueOnce(new ApiError("Finding is not accepted or dismissed", 409, "conflict"));
    get.mockResolvedValueOnce(PREVIEW);
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole("button", { name: "Turn into eval case" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Finding is not accepted or dismissed");
    expect(screen.getByRole("button", { name: "Save case" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("src/config.ts")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save case" })).toBeEnabled();
  });
});
