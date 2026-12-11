/* The reader with its real hooks over a mocked API client; next/navigation is a store that
   `router.replace` updates (client/INSIGHTS.md "Page tests that vi.mock next/navigation"). */
import React from "react";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import type { SpecFile } from "@devdigest/shared";
import contextMessages from "@/../messages/en/context.json";
import { ApiError } from "@/lib/api-error";

const nav = vi.hoisted(() => {
  let params = new URLSearchParams("");
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  return {
    getParams: () => params,
    setParams: (q: string) => {
      params = new URLSearchParams(q);
      notify();
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    replace: vi.fn((url: string) => {
      params = new URLSearchParams(url.split("?")[1] ?? "");
      notify();
    }),
    push: vi.fn(),
  };
});
vi.mock("next/navigation", async () => {
  const react = await import("react");
  return {
    useRouter: () => ({ replace: nav.replace, push: nav.push }),
    useSearchParams: () => react.useSyncExternalStore(nav.subscribe, nav.getParams, nav.getParams),
  };
});

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() }));
vi.mock("@/lib/api", () => ({ API_BASE: "http://api.test", api }));

import { ContextReader } from "./ContextReader";

const JOB = "00000000-0000-4000-8000-0000000000aa";
const B: SpecFile = { path: "docs/adr/b.md", tokens: 42, type: "docs", attached_to: [] };
const A: SpecFile = { path: "specs/a.md", tokens: 100, type: "specs", attached_to: [] };
const NEW: SpecFile = { path: "specs/new.md", tokens: 7, type: "specs", attached_to: [] };
const TEXTS: Record<string, string> = {
  "docs/adr/b.md": "# Decision B\n\nbody b",
  "specs/a.md": "# Rules A\n\nbody a",
  "specs/new.md": "# Fresh\n\nadded by the sync",
};

const state = {
  list: [B, A] as SpecFile[],
  listError: false,
  sync: { last_synced_at: "2026-12-10T10:00:00.000Z", last_synced_sha: "abcdef1234567", job: null } as unknown,
};

function route(path: string) {
  if (path === "/repos/r1/context") {
    return state.listError ? Promise.reject(new ApiError("down", 500)) : Promise.resolve(state.list);
  }
  if (path === "/repos/r1/context/sync") return Promise.resolve(state.sync);
  if (path.startsWith("/repos/r1/context/file?path=")) {
    const p = decodeURIComponent(path.split("=")[1]!);
    const f = state.list.find((d) => d.path === p);
    return f ? Promise.resolve({ ...f, content: TEXTS[p] ?? "" }) : Promise.reject(new ApiError("nf", 404));
  }
  return Promise.reject(new Error(`unexpected GET ${path}`));
}

function renderReader() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ context: contextMessages }}>
        <a href="/somewhere/else">pulls</a>
        <ContextReader repoId="r1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const panel = () => screen.getByRole("region", { name: "Documents" });
const item = async (path: string) =>
  within(await screen.findByRole("region", { name: "Documents" })).findByRole("button", { name: path });

/** Types into the Edit tab so the draft differs from the shown document. */
async function makeDraft(user: ReturnType<typeof userEvent.setup>, extra = " edited") {
  await user.click(screen.getByRole("tab", { name: "Edit" }));
  await user.type(await screen.findByRole("textbox", { name: "Document text" }), extra);
}

beforeEach(() => {
  nav.setParams("");
  nav.replace.mockClear();
  nav.push.mockClear();
  api.get.mockReset().mockImplementation(route);
  api.post.mockReset();
  api.put.mockReset();
  api.patch.mockReset();
  state.list = [B, A];
  state.listError = false;
  state.sync = { last_synced_at: "2026-12-10T10:00:00.000Z", last_synced_sha: "abcdef1234567", job: null };
});
afterEach(cleanup);

describe("ContextReader", () => {
  it("AC-1 / AC-4 / AC-2: lists every document flat in path order; without ?path= the first is shown and its path is written with replace; clicking another shows its text", async () => {
    const user = userEvent.setup();
    renderReader();

    expect(await screen.findByRole("heading", { level: 1, name: "Project Context" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    await item("specs/a.md");
    const buttons = within(panel()).getAllByRole("button", { name: /\.md$/ });
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["docs/adr/b.md", "specs/a.md"]);
    expect(await screen.findByRole("heading", { name: "Decision B" })).toBeInTheDocument();
    expect(nav.replace).toHaveBeenCalledWith("?path=docs%2Fadr%2Fb.md");
    expect(screen.getByRole("button", { name: "docs/adr/b.md" })).toHaveAttribute("aria-current", "true");

    await user.click(await item("specs/a.md"));
    expect(await screen.findByRole("heading", { name: "Rules A" })).toBeInTheDocument();
    expect(nav.replace).toHaveBeenLastCalledWith("?path=specs%2Fa.md");
    expect(screen.getByRole("button", { name: "specs/a.md" })).toHaveAttribute("aria-current", "true");

    screen.getByRole("button", { name: "docs/adr/b.md" }).focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("heading", { name: "Decision B" })).toBeInTheDocument();
  });

  it("AC-4: ?path= selects the document and nothing is written to the URL", async () => {
    nav.setParams("path=specs%2Fa.md");
    renderReader();

    expect(await screen.findByRole("heading", { name: "Rules A" })).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("AC-5: an unknown ?path= shows the not-found message and the panel stays usable", async () => {
    const user = userEvent.setup();
    nav.setParams("path=gone.md");
    renderReader();

    expect(
      await screen.findByText("This document is not in the list any more. Pick another one or resync."),
    ).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining("gone.md"));
    await user.click(await item("specs/a.md"));
    expect(await screen.findByRole("heading", { name: "Rules A" })).toBeInTheDocument();
  });

  it("AC-8: filtering out the shown document keeps it in the reading pane", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });

    await user.type(screen.getByLabelText("Filter by path…"), "adr");
    expect(within(panel()).queryByRole("button", { name: "specs/a.md" })).not.toBeInTheDocument();
    expect(within(panel()).getByRole("button", { name: "docs/adr/b.md" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rules A" })).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Filter by path…"));
    await user.type(screen.getByLabelText("Filter by path…"), "zzz");
    expect(screen.getByText("No document matches the filter.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rules A" })).toBeInTheDocument();
  });

  it("AC-12: the footer shows the totals of all documents, then the last sync", async () => {
    renderReader();

    expect(await screen.findByText("2 files · ≈ 142 tokens total")).toBeInTheDocument();
    expect(await screen.findByText(/^Refreshed .+ · abcdef1$/)).toBeInTheDocument();
  });

  it("SPEC-01 AC-5: a list error shows the error state with Retry and no footer; an empty repo keeps the Resync action", async () => {
    const user = userEvent.setup();
    state.listError = true;
    const view = renderReader();

    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.queryByText(/tokens total/)).not.toBeInTheDocument();
    state.listError = false;
    state.list = [];
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No documents in specs/, docs/ or insights/")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resync" })).toBeEnabled();
    expect(screen.queryByRole("region", { name: "Documents" })).not.toBeInTheDocument();
    view.unmount();
  });

  it("AC-15 / AC-14: Resync disables the button while the job runs; when it is done a document added by the sync appears without a reload", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    api.post.mockResolvedValue({ job_id: JOB, joined: false });
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });
    expect(within(panel()).queryByRole("button", { name: "specs/new.md" })).not.toBeInTheDocument();

    // the sync-state read that follows the start already reports the job as done
    state.list = [B, A, NEW];
    state.sync = {
      last_synced_at: "2026-12-10T11:00:00.000Z",
      last_synced_sha: "1234567abcdef",
      job: { id: JOB, status: "done", finished_at: null },
    };
    await user.click(screen.getByRole("button", { name: "Resync" }));
    expect(api.post).toHaveBeenCalledWith("/repos/r1/context/reindex");

    expect(await within(panel()).findByRole("button", { name: "specs/new.md" })).toBeInTheDocument();
    expect(await screen.findByText("3 files · ≈ 149 tokens total")).toBeInTheDocument();
    expect(await screen.findByText(/· 1234567$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resync" })).toBeEnabled();
  });

  it("AC-16: a failed reindex shows the role=alert message while the list and selection stay", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    api.post.mockRejectedValue(new ApiError("no clone", 422, "repo_not_cloned"));
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });

    await user.click(screen.getByRole("button", { name: "Resync" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t resync the documents. The list shows the last synced state. Try again.",
    );
    expect(screen.getByRole("button", { name: "docs/adr/b.md" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rules A" })).toBeInTheDocument();
  });

  it("AC-23: a 429 shows 'Synced moments ago. Try again in N s.'", async () => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(new ApiError("slow", 429, "reindex_throttled", { retry_after_s: 21 }));
    renderReader();
    await screen.findByText("2 files · ≈ 142 tokens total");

    await user.click(screen.getByRole("button", { name: "Resync" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Synced moments ago. Try again in 21 s.");
  });

  it("AC-24: opening while a resync job runs shows Resyncing… with a disabled button", async () => {
    state.sync = {
      last_synced_at: null,
      last_synced_sha: null,
      job: { id: JOB, status: "running", finished_at: null },
    };
    renderReader();

    expect(await screen.findByRole("button", { name: "Resyncing…" })).toBeDisabled();
    expect(within(panel()).getByRole("status")).toHaveTextContent("Resyncing…");
    expect(screen.getByText("Refreshed: unknown, resync to update")).toBeInTheDocument();
  });

  it("AC-20: with a dirty draft, selecting another document or starting a resync asks first; Keep editing cancels, Discard proceeds", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    api.post.mockResolvedValue({ job_id: JOB, joined: false });
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });
    await makeDraft(user);

    await user.click(screen.getByRole("button", { name: "docs/adr/b.md" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Discard your unsaved changes?");
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(nav.replace).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Document text" })).toHaveValue("# Rules A\n\nbody a edited");
    expect(screen.getByRole("button", { name: "docs/adr/b.md" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Resync" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));

    await user.click(screen.getByRole("button", { name: "docs/adr/b.md" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(nav.replace).toHaveBeenCalledWith("?path=docs%2Fadr%2Fb.md");
    expect(await screen.findByRole("heading", { name: "Decision B" })).toBeInTheDocument();
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
  });

  it("AC-20: an in-app link click with a dirty draft asks first and navigates only after Discard", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });
    await makeDraft(user);

    await user.click(screen.getByRole("link", { name: "pulls" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(nav.push).toHaveBeenCalledWith("/somewhere/else");
  });

  it("AC-20: a draft equal to the document text is not dirty — switching documents asks nothing", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });

    await user.click(screen.getByRole("tab", { name: "Edit" }));
    await user.click(screen.getByRole("button", { name: "docs/adr/b.md" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(nav.replace).toHaveBeenCalledWith("?path=docs%2Fadr%2Fb.md");
  });

  it("SPEC-05 AC-21 / AC-25 (rev 3): Save PUTs the text to the clone; Preview then shows the saved text with no unsaved badge", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    api.put.mockImplementation((_url: string, body: { path: string; content: string }) =>
      Promise.resolve({ ...A, tokens: 120, content: body.content }),
    );
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });
    await makeDraft(user, "\n\n## Saved part");

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(api.put).toHaveBeenCalledWith("/repos/r1/context/file", {
      path: "specs/a.md",
      content: "# Rules A\n\nbody a\n\n## Saved part",
    });
    expect(await screen.findByText("Saved to the local clone.")).toBeInTheDocument();
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(screen.getByRole("heading", { name: "Saved part" })).toBeInTheDocument();
    // The list is refetched for the new token count.
    expect(api.get.mock.calls.filter(([u]) => u === "/repos/r1/context").length).toBeGreaterThan(1);
    // Switching documents after a save asks nothing: no unsaved changes remain.
    await user.click(screen.getByRole("button", { name: "docs/adr/b.md" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // The save status belongs to the saved document: it does not follow onto another one.
    expect(await screen.findByRole("region", { name: "docs/adr/b.md" })).toBeInTheDocument();
    expect(screen.queryByText("Saved to the local clone.")).not.toBeInTheDocument();
  });

  it("SPEC-05 AC-21 (rev 3): a failed save keeps the changes and shows the save error", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    api.put.mockRejectedValue(new ApiError("nope", 422));
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });
    await makeDraft(user, " kept");

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the document.");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Document text" })).toHaveValue("# Rules A\n\nbody a kept");
  });

  it("AC-21 (rev 3): typing sends no request and writes no browser storage until Save", async () => {
    const user = userEvent.setup();
    nav.setParams("path=specs%2Fa.md");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    renderReader();
    await screen.findByRole("heading", { name: "Rules A" });
    const getsBefore = api.get.mock.calls.length;

    await makeDraft(user, " typed words");

    expect(api.get.mock.calls.length).toBe(getsBefore);
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
    expect(api.patch).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    setItem.mockRestore();
    await act(async () => {});
  });
});
