import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import contextMessages from "@/../messages/en/context.json";
import { ReaderFooter } from "./ReaderFooter";

const AT = "2026-12-10T10:00:00.000Z";
const NOW = new Date("2026-12-10T10:05:00.000Z");
const ABSOLUTE = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(AT));

function renderFooter(lastSync: { at: string | null; sha: string | null }) {
  return render(
    <NextIntlClientProvider locale="en" now={NOW} messages={{ context: contextMessages }}>
      <ReaderFooter files={2} tokens={142} lastSync={lastSync} />
    </NextIntlClientProvider>,
  );
}

afterEach(cleanup);

describe("ReaderFooter", () => {
  it("AC-12: shows the totals, then 'Refreshed <relative> · <sha7>'; the absolute time appears on hover and on focus", async () => {
    const user = userEvent.setup();
    renderFooter({ at: AT, sha: "abcdef1234567890" });

    expect(screen.getByText("2 files · ≈ 142 tokens total")).toBeInTheDocument();
    const refreshed = screen.getByText("Refreshed 5 minutes ago · abcdef1");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.hover(refreshed);
    expect(screen.getByRole("tooltip")).toHaveTextContent(ABSOLUTE);
    await user.unhover(refreshed);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.tab();
    expect(refreshed).toHaveFocus();
    expect(screen.getByRole("tooltip")).toHaveTextContent(ABSOLUTE);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("AC-12: with no recorded sync it shows 'Refreshed: unknown, resync to update'", () => {
    renderFooter({ at: null, sha: null });
    expect(screen.getByText("Refreshed: unknown, resync to update")).toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
