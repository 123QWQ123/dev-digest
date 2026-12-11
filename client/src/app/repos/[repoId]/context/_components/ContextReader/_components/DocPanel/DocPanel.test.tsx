import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { SpecFile } from "@devdigest/shared";
import contextMessages from "@/../messages/en/context.json";
import { DocPanel } from "./DocPanel";

const DOCS: SpecFile[] = [
  { path: "docs/adr/b.md", tokens: 42, type: "docs", attached_to: [] },
  { path: "specs/a.md", tokens: 100, type: "specs", attached_to: [] },
];
const LONG = "docs/architecture/decisions/2026/very-long-directory-name/0007-use-a-two-pane-reader.md";

type Resync = Parameters<typeof DocPanel>[0]["resync"];

function renderPanel(over: { docs?: SpecFile[]; selectedPath?: string | null; resync?: Partial<Resync> } = {}) {
  const onSelect = vi.fn();
  const onResync = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={{ context: contextMessages }}>
      <DocPanel
        heading={<h1>Project Context</h1>}
        repoName="acme/payments"
        docs={over.docs ?? DOCS}
        selectedPath={over.selectedPath ?? "specs/a.md"}
        filter=""
        onFilterChange={vi.fn()}
        onSelect={onSelect}
        resync={{ phase: "idle", retryAfterS: null, onResync, ...over.resync }}
      />
    </NextIntlClientProvider>,
  );
  return { onSelect, onResync };
}

afterEach(cleanup);

describe("DocPanel", () => {
  it("AC-1 / AC-3: heading + repo on top; each item shows file name over folder, type badge and tokens; only the shown item is aria-current", () => {
    renderPanel();

    expect(screen.getByRole("heading", { name: "Project Context" })).toBeInTheDocument();
    expect(screen.getByText("acme/payments")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText("b.md")).toBeInTheDocument();
    expect(within(items[0]!).getByText("docs/adr/")).toBeInTheDocument();
    expect(within(items[0]!).getByText("docs")).toBeInTheDocument();
    expect(within(items[0]!).getByText("42 tokens")).toBeInTheDocument();
    expect(within(items[1]!).getByText("100 tokens")).toBeInTheDocument();

    const active = screen.getByRole("button", { name: "specs/a.md" });
    const other = screen.getByRole("button", { name: "docs/adr/b.md" });
    expect(active).toHaveAttribute("aria-current", "true");
    expect(other).not.toHaveAttribute("aria-current");
  });

  it("AC-2: Enter on a focused item selects it; a very long path keeps its file name visible and its full accessible name", async () => {
    const user = userEvent.setup();
    const { onSelect } = renderPanel({ docs: [{ path: LONG, tokens: 1, type: "docs" }, ...DOCS] });

    const long = screen.getByRole("button", { name: LONG });
    expect(long).toHaveAttribute("title", LONG);
    expect(within(long).getByText("0007-use-a-two-pane-reader.md")).toBeInTheDocument();
    expect(within(long).getByText("docs/architecture/decisions/2026/very-long-directory-name/")).toBeInTheDocument();

    screen.getByRole("button", { name: "docs/adr/b.md" }).focus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("docs/adr/b.md");
  });

  it("AC-14: while a resync runs the button is disabled and labelled Resyncing…, announced in a polite live region", () => {
    renderPanel({ resync: { phase: "running" } });

    expect(screen.getByRole("button", { name: "Resyncing…" })).toBeDisabled();
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Resyncing…");
  });

  it("AC-14: idle shows an enabled Resync button and an empty (but mounted) live region; a click starts the resync", async () => {
    const user = userEvent.setup();
    const { onResync } = renderPanel();

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await user.click(screen.getByRole("button", { name: "Resync" }));
    expect(onResync).toHaveBeenCalledTimes(1);
  });

  it("AC-16: a failed resync shows the role=alert message", () => {
    renderPanel({ resync: { phase: "error" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn’t resync the documents. The list shows the last synced state. Try again.",
    );
  });

  it("AC-23: a throttled resync shows 'Synced moments ago. Try again in 12 s.'", () => {
    renderPanel({ resync: { phase: "throttled", retryAfterS: 12 } });
    expect(screen.getByRole("alert")).toHaveTextContent("Synced moments ago. Try again in 12 s.");
  });
});
