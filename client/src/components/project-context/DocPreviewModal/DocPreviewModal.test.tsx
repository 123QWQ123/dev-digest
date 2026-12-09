import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-error";
import contextMessages from "../../../../messages/en/context.json";

const get = vi.fn();
vi.mock("@/lib/api", () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

import { DocPreviewModal } from "./DocPreviewModal";

function Harness() {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Preview specs/a.md</button>
      {open && <DocPreviewModal repoId="r1" path="specs/a.md" tokens={120} onClose={() => setOpen(false)} />}
    </>
  );
}

function renderHarness() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ context: contextMessages }}>
        <Harness />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  get.mockReset();
});

describe("DocPreviewModal", () => {
  it("AC-4: shows path, tokens and rendered markdown; Esc closes and focus returns to the opener", async () => {
    get.mockResolvedValue({ path: "specs/a.md", tokens: 120, type: "specs", content: "# Rules\n\n- no direct db imports" });
    const user = userEvent.setup();
    renderHarness();

    const opener = screen.getByRole("button", { name: "Preview specs/a.md" });
    await user.click(opener);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("specs/a.md");
    expect(dialog).toHaveTextContent("120 tokens");
    expect(await screen.findByRole("heading", { name: "Rules" })).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("no direct db imports");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("AC-4: an unreadable file shows the error text; Tab stays inside the dialog", async () => {
    get.mockRejectedValue(new ApiError("unreadable", 422));
    const user = userEvent.setup();
    renderHarness();

    await user.click(screen.getByRole("button", { name: "Preview specs/a.md" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("can’t be shown");

    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
  });
});
