import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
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
  budget: 8000,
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
    expect(await screen.findByRole("checkbox", { name: "specs/a.md" })).toBeInTheDocument();
  });

  it("AC-6: ticking saves the set for (agent, repo); AC-8: arrows reorder and save", async () => {
    const attached = setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 });
    serve(attached);
    put.mockResolvedValue(attached);
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByRole("checkbox", { name: "docs/b.md" }));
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

  it("AC-10: the warning names the budget and the documents that would be dropped", async () => {
    const src = { kind: "agent" as const, name: "reviewer" };
    serve(
      setOf({
        budget: 250,
        items: [item("specs/a.md", 100, "specs"), item("docs/b.md", 200, "docs")],
        total_tokens: 300,
        effective: [
          { path: "specs/a.md", source: src, tokens: 100, status: "included" },
          { path: "docs/b.md", source: src, tokens: 200, status: "over_budget" },
        ],
      }),
    );
    renderTab();

    const warning = await screen.findByText(/exceed the project-context budget of 250 tokens/);
    expect(warning).toHaveTextContent("docs/b.md");
    expect(warning).not.toHaveTextContent("specs/a.md");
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

    await user.click(screen.getByRole("checkbox", { name: "docs/b.md" }));
    expect(sentPaths()[0]).toEqual(["specs/a.md", "gone.md", "docs/b.md"]);

    await user.click(screen.getByRole("button", { name: "Remove gone.md" }));
    expect(sentPaths()[1]).toEqual(["specs/a.md"]);
  });

  it("AC-21: a failed save shows the set the server returns (refetched, no client snapshot) and shows context.attach.saveError", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 }));
    put.mockRejectedValue(new ApiError("boom", 500));
    const user = userEvent.setup();
    renderTab();

    const b = await screen.findByRole("checkbox", { name: "docs/b.md" });
    expect(b).not.toBeChecked();
    await user.click(b);

    expect(await screen.findByText(contextMessages.attach.saveError)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "docs/b.md" })).not.toBeChecked());
    expect(screen.getByRole("checkbox", { name: "specs/a.md" })).toBeChecked();
    expect(screen.getByText("1 of 3 attached")).toBeInTheDocument();
    const attachmentGets = () => get.mock.calls.filter((c) => String(c[0]).includes("/context/attachments/")).length;
    expect(attachmentGets()).toBeGreaterThanOrEqual(2); // initial load + refetch after the failure
  });

  it("the filter narrows the rows, disables reordering and never changes the attachments", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs"), item("docs/b.md", 200, "docs")], total_tokens: 300 }));
    const user = userEvent.setup();
    renderTab();

    await user.type(await screen.findByLabelText("Filter by path…"), "B.MD");
    expect(screen.queryByRole("checkbox", { name: "specs/a.md" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Move docs/b.md up")).toBeDisabled();
    expect(screen.getByText("2 of 3 attached")).toBeInTheDocument();
    expect(put).not.toHaveBeenCalled();
  });

  it("the skill variant shows the serialized path list under ## Project context", async () => {
    serve(setOf({ items: [item("specs/a.md", 100, "specs")], total_tokens: 100 }));
    renderTab("skill");

    expect(await screen.findByText("Serializes as")).toBeInTheDocument();
    const block = screen.getByText(/## Project context/);
    expect(within(block.parentElement as HTMLElement).getByText(/specs\/a\.md/, { selector: "pre" })).toBeInTheDocument();
  });

  it("AC-23: the skill variant groups the serialized paths under ### <type> sub-headings", async () => {
    serve(setOf({ items: [item("docs/b.md", 200, "docs"), item("specs/a.md", 100, "specs")], total_tokens: 300 }));
    renderTab("skill");

    await screen.findByText("Serializes as");
    const pre = screen.getByText(/## Project context/, { selector: "pre" });
    expect(pre.textContent).toBe("## Project context\n### docs\ndocs/b.md\n### specs\nspecs/a.md");
  });
});
