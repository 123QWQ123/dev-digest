import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ContextAttachmentSet, SpecFile } from "@devdigest/shared";
import { ApiError } from "@/lib/api-error";
import contextMessages from "../../../../messages/en/context.json";

const get = vi.fn();
const put = vi.fn();
vi.mock("@/lib/api", () => ({ api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a) } }));
vi.mock("@/lib/repo-context", () => ({ useActiveRepo: () => ({ repoId: "r1" }) }));

import { ContextAttachTab } from "./ContextAttachTab";

const OWNER = { kind: "agent" as const, id: "00000000-0000-4000-8000-000000000001", name: "reviewer" };
const FILES: SpecFile[] = [
  { path: "specs/a.md", tokens: 100, type: "specs" },
  { path: "docs/b.md", tokens: 200, type: "docs" },
  { path: "insights/c.md", tokens: 50, type: "insights" },
];
const setOf = (over: Partial<ContextAttachmentSet> = {}): ContextAttachmentSet => ({
  repo_id: "00000000-0000-4000-8000-0000000000aa",
  owner: OWNER,
  items: [],
  total_tokens: 0,
  effective: [],
  ...over,
});
const item = (path: string, tokens: number, type: "specs" | "docs" | "insights" | null, missing = false) => ({
  path,
  tokens,
  missing,
  type,
});

function serve(set: ContextAttachmentSet, files: SpecFile[] | Error = FILES) {
  get.mockImplementation((url: string) => {
    if (url.endsWith("/context")) return files instanceof Error ? Promise.reject(files) : Promise.resolve(files);
    if (url.includes("/context/attachments/")) return Promise.resolve(set);
    if (url.includes("/context/file")) return Promise.resolve({ path: "specs/a.md", tokens: 100, type: "specs", content: "# Title" });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
}

function renderTab(variant: "agent" | "skill" = "agent") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ context: contextMessages }}>
        <ContextAttachTab ownerKind={variant} ownerId={OWNER.id} variant={variant} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const PUT_URL = `/repos/r1/context/attachments/agent/${OWNER.id}`;
const sentPaths = () => put.mock.calls.map((c) => (c[1] as { paths: string[] }).paths);

afterEach(cleanup);
beforeEach(() => {
  get.mockReset();
  put.mockReset();
});

describe("ContextAttachTab", () => {
  it("AC-5: a list error shows an error state with Retry, not an empty list", async () => {
    serve(setOf(), new ApiError("repo not cloned", 422, "repo_not_cloned"));
    const user = userEvent.setup();
    renderTab();

    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.queryByText(/No documents in specs/)).not.toBeInTheDocument();

    serve(setOf());
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("switch", { name: "specs/a.md" })).toBeInTheDocument();
  });

  it("AC-6: ticking saves the set for (agent, repo); AC-8: arrows reorder and save", async () => {
    const attached = setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 });
    serve(attached);
    put.mockResolvedValue(attached);
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByRole("switch", { name: "docs/b.md" }));
    expect(put).toHaveBeenLastCalledWith(PUT_URL, { paths: ["specs/a.md", "docs/b.md"] });
    expect(sentPaths()).toEqual([["specs/a.md", "docs/b.md"]]);
  });

  it("AC-8: ↑/↓ buttons reorder and save in the new order", async () => {
    const two = setOf({ items: [item("specs/a.md", 100, "specs"), item("docs/b.md", 200, "docs")], total_tokens: 300 });
    serve(two);
    put.mockResolvedValue(two);
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByRole("button", { name: "Move specs/a.md down" }));
    expect(sentPaths()).toEqual([["docs/b.md", "specs/a.md"]]);
  });

  it("AC-9: header shows N of M attached and the footer the token sum", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs"), item("docs/b.md", 200, "docs")], total_tokens: 300 }));
    renderTab();

    expect(await screen.findByText("2 of 3 attached")).toBeInTheDocument();
    expect(screen.getByText("≈ 300 tokens")).toBeInTheDocument();
  });

  it("AC-10 (rev 6): above 20 000 effective tokens a soft notice shows the total; nothing is dropped", async () => {
    const src = { kind: "agent" as const, name: "reviewer" };
    serve(
      setOf({
        items: [item("specs/a.md", 15000, "specs"), item("docs/b.md", 9000, "docs")],
        total_tokens: 24000,
        effective: [
          { path: "specs/a.md", source: src, tokens: 15000, status: "included" },
          { path: "docs/b.md", source: src, tokens: 9000, status: "included" },
        ],
      }),
    );
    renderTab();

    const notice = await screen.findByText(/Large context: about 24,000 tokens/);
    expect(notice).toHaveTextContent("All of them are sent");
    expect(screen.queryByText(/budget/i)).not.toBeInTheDocument();
  });

  it("AC-9 (rev 7): under the title the attached tokens and the injection note are shown; the filter is its own full-width row", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 }));
    renderTab();

    expect(await screen.findByRole("heading", { name: "Project Context" })).toBeInTheDocument();
    expect(screen.getByText("1 of 3 attached")).toBeInTheDocument();
    const note = screen.getByText(/injected in full, in this order, as an untrusted block/);
    expect(note).toHaveTextContent("≈ 100 tokens attached");
    expect(screen.getByRole("textbox", { name: "Filter by path…" })).toHaveStyle({ width: "100%" });
  });

  it("AC-6 (rev 7): each row is a switch named by the path, with the attach position #n for attached rows", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 }));
    renderTab();

    expect(await screen.findByRole("switch", { name: "specs/a.md" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "docs/b.md" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.queryByText("#2")).not.toBeInTheDocument();
  });

  it("AC-10 (rev 6): at or below 20 000 effective tokens there is no notice", async () => {
    const src = { kind: "agent" as const, name: "reviewer" };
    serve(
      setOf({
        items: [item("specs/a.md", 20000, "specs")],
        total_tokens: 20000,
        effective: [{ path: "specs/a.md", source: src, tokens: 20000, status: "included" }],
      }),
    );
    renderTab();

    expect(await screen.findByText("1 of 3 attached")).toBeInTheDocument();
    expect(screen.queryByText(/Large context/)).not.toBeInTheDocument();
  });

  it("AC-11: a missing attachment shows a marker and Remove, is excluded from the total, and rides along in saves", async () => {
    const withMissing = setOf({
      items: [item("specs/a.md", 100, "specs"), item("gone.md", 0, null, true)],
      total_tokens: 100,
    });
    serve(withMissing);
    put.mockResolvedValue(withMissing);
    const user = userEvent.setup();
    renderTab();

    expect(await screen.findByText("missing")).toBeInTheDocument();
    expect(screen.getByText("≈ 100 tokens")).toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "docs/b.md" }));
    expect(sentPaths()[0]).toEqual(["specs/a.md", "gone.md", "docs/b.md"]);

    await user.click(screen.getByRole("button", { name: "Remove gone.md" }));
    expect(sentPaths()[1]).toEqual(["specs/a.md"]);
  });

  it("AC-21: a failed save shows the set the server returns (refetched, no client snapshot) and shows context.attach.saveError", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 }));
    put.mockRejectedValue(new ApiError("boom", 500));
    const user = userEvent.setup();
    renderTab();

    const b = await screen.findByRole("switch", { name: "docs/b.md" });
    expect(b).not.toBeChecked();
    await user.click(b);

    expect(await screen.findByText(contextMessages.attach.saveError)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("switch", { name: "docs/b.md" })).not.toBeChecked());
    expect(screen.getByRole("switch", { name: "specs/a.md" })).toBeChecked();
    expect(screen.getByText("1 of 3 attached")).toBeInTheDocument();
    const attachmentGets = () => get.mock.calls.filter((c) => String(c[0]).includes("/context/attachments/")).length;
    expect(attachmentGets()).toBeGreaterThanOrEqual(2); // initial load + refetch after the failure
  });

  it("the filter narrows the rows, disables reordering and never changes the attachments", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs"), item("docs/b.md", 200, "docs")], total_tokens: 300 }));
    const user = userEvent.setup();
    renderTab();

    await user.type(await screen.findByLabelText("Filter by path…"), "B.MD");
    expect(screen.queryByRole("switch", { name: "specs/a.md" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Move docs/b.md up")).toBeDisabled();
    expect(screen.getByText("2 of 3 attached")).toBeInTheDocument();
    expect(put).not.toHaveBeenCalled();
  });

  it("the skill variant shows the serialized path list under ## Project context", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 }));
    renderTab("skill");

    expect(await screen.findByText("Serializes as")).toBeInTheDocument();
    const pre = screen.getByText(/## Project context/, { selector: "pre" });
    expect(pre).toHaveTextContent("specs/a.md");
  });

  it("AC-23: the skill variant groups the serialized paths under ### <type> sub-headings", async () => {
    serve(setOf({ items: [item("docs/b.md", 200, "docs"), item("specs/a.md", 100, "specs")], total_tokens: 300 }));
    renderTab("skill");

    await screen.findByText("Serializes as");
    const pre = screen.getByText(/## Project context/, { selector: "pre" });
    expect(pre.textContent).toBe("## Project context\n### docs\ndocs/b.md\n### specs\nspecs/a.md");
  });
});
