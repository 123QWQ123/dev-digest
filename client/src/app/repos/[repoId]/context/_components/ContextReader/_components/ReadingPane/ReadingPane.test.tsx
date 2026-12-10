import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { SpecFile } from "@devdigest/shared";
import contextMessages from "@/../messages/en/context.json";
import { ApiError } from "@/lib/api-error";
import { ReadingPane } from "./ReadingPane";

const DOC: SpecFile = {
  path: "specs/a.md",
  tokens: 100,
  type: "specs",
  attached_to: [
    { kind: "agent", id: "00000000-0000-4000-8000-000000000001", name: "reviewer" },
    { kind: "skill", id: "00000000-0000-4000-8000-000000000002", name: "house-rules" },
  ],
};
const TEXT = "# Rules\n\nbody text";

type FileView = Parameters<typeof ReadingPane>[0]["file"];
const loaded: FileView = { text: TEXT, isLoading: false, error: null, onRetry: vi.fn() };

/** The page owns the draft; this harness plays that role. */
function Harness({ doc = DOC, file = loaded, onDiscard }: { doc?: SpecFile; file?: FileView; onDiscard?: () => void }) {
  const [draft, setDraft] = React.useState<string | null>(null);
  return (
    <NextIntlClientProvider locale="en" messages={{ context: contextMessages }}>
      <ReadingPane
        doc={doc}
        file={file}
        draft={draft}
        onDraftChange={setDraft}
        onDiscardDraft={() => {
          onDiscard?.();
          setDraft(null);
        }}
      />
    </NextIntlClientProvider>
  );
}

afterEach(cleanup);

describe("ReadingPane", () => {
  it("AC-2 / AC-9 / AC-10: toolbar shows path, type, tokens and attached agents/skills; Preview is the default tab and renders markdown", () => {
    render(<Harness />);

    const toolbar = screen.getByRole("group", { name: "Attached to" });
    expect(within(toolbar).getByText("reviewer")).toBeInTheDocument();
    expect(within(toolbar).getByText("house-rules")).toBeInTheDocument();
    expect(screen.getAllByText("specs/a.md").length).toBeGreaterThan(0);
    expect(screen.getByText("specs")).toBeInTheDocument();
    expect(screen.getByText("100 tokens")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Preview" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Edit" })).toBeEnabled();
    expect(screen.getByRole("heading", { name: "Rules" })).toBeInTheDocument();
  });

  it("AC-9: a document attached to nothing shows 'Not attached'", () => {
    render(<Harness doc={{ ...DOC, attached_to: [] }} />);
    expect(screen.getByText("Not attached")).toBeInTheDocument();
  });

  it("AC-6: while the text loads a line-shaped skeleton is shown instead of the text", () => {
    render(<Harness file={{ text: undefined, isLoading: true, error: null, onRetry: vi.fn() }} />);

    const loading = screen.getByRole("status", { name: "Loading…" });
    expect(loading.children.length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByRole("heading", { name: "Rules" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Edit" })).toBeDisabled();
  });

  it("AC-7: 422 shows context.preview.loadError, any other error context.reader.loadFailed; Retry refetches; Edit is disabled", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const view = render(
      <Harness file={{ text: undefined, isLoading: false, error: new ApiError("x", 422, "file_unreadable"), onRetry }} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("This document can’t be shown (too large or not valid text).");
    expect(screen.getByRole("tab", { name: "Edit" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    view.unmount();

    render(
      <Harness file={{ text: undefined, isLoading: false, error: new ApiError("x", 0, "network_error"), onRetry }} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load this document. Try again.");
  });

  it("AC-18: Edit shows a labelled textarea pre-filled with the text; the draft notice is its description", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("tab", { name: "Edit" }));
    const field = screen.getByRole("textbox", { name: "Draft text" });
    expect(field).toHaveValue(TEXT);
    expect(field).toHaveAccessibleDescription(
      "Draft only. Changes are not saved anywhere and are lost when you switch documents, resync or reload.",
    );
  });

  it("AC-19: a changed draft renders in Preview with the Unsaved draft badge; Discard draft restores the text; toolbar tokens stay", async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn();
    render(<Harness onDiscard={onDiscard} />);

    expect(screen.queryByText("Unsaved draft")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: "Draft text" }), "\n\n## Added");
    await user.click(screen.getByRole("tab", { name: "Preview" }));

    expect(screen.getByText("Unsaved draft")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Added" })).toBeInTheDocument();
    expect(screen.getByText("100 tokens")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Discard draft" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Unsaved draft")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Added" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rules" })).toBeInTheDocument();
  });

  it("AC-19: typing the text back to the original is no longer a draft", async () => {
    const user = userEvent.setup();
    render(<Harness file={{ ...loaded, text: "abc" }} />);

    await user.click(screen.getByRole("tab", { name: "Edit" }));
    const field = screen.getByRole("textbox", { name: "Draft text" });
    await user.type(field, "d");
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(screen.getByText("Unsaved draft")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: "Draft text" }), "{Backspace}");
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(screen.queryByText("Unsaved draft")).not.toBeInTheDocument();
  });

  it("AC-21: typing a draft sends no request and writes nothing to local or session storage", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    render(<Harness />);

    await user.click(screen.getByRole("tab", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: "Draft text" }), "secret draft words");

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    fetchSpy.mockRestore();
    setItem.mockRestore();
  });
});
