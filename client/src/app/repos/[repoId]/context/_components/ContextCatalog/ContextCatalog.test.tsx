import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { SpecFile } from "@devdigest/shared";
import contextMessages from "../../../../../../../messages/en/context.json";

type Q = { data?: SpecFile[]; isLoading: boolean; isError: boolean; refetch: () => void };
const refetch = vi.fn();
let query: Q;
vi.mock("@/lib/hooks/context", () => ({
  useContextFiles: () => query,
  useContextFile: () => ({
    data: { path: "specs/a.md", tokens: 100, type: "specs", content: "# Rules\n\nbody" },
    isLoading: false,
    isError: false,
  }),
}));

import { ContextCatalog } from "./ContextCatalog";

const FILES: SpecFile[] = [
  {
    path: "specs/a.md",
    tokens: 100,
    type: "specs",
    attached_to: [
      { kind: "agent", id: "00000000-0000-4000-8000-000000000001", name: "reviewer" },
      { kind: "skill", id: "00000000-0000-4000-8000-000000000002", name: "house-rules" },
    ],
  },
  { path: "docs/adr/b.md", tokens: 42, type: "docs", attached_to: [] },
];

function renderCatalog() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ context: contextMessages }}>
      <ContextCatalog repoId="r1" />
    </NextIntlClientProvider>,
  );
}

afterEach(cleanup);
beforeEach(() => {
  refetch.mockReset();
  query = { data: FILES, isLoading: false, isError: false, refetch };
});

describe("ContextCatalog", () => {
  it("AC-3: lists path, type badge, tokens and the attached agents and skills; AC-4: Preview opens the document", async () => {
    const user = userEvent.setup();
    renderCatalog();

    expect(screen.getByRole("heading", { level: 1, name: "Project Context" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const [a, b] = screen.getAllByRole("listitem");
    expect(within(a!).getByText("specs/a.md")).toBeInTheDocument();
    expect(within(a!).getByText("specs")).toBeInTheDocument();
    expect(within(a!).getByText("100 tokens")).toBeInTheDocument();
    expect(within(a!).getByText("reviewer")).toBeInTheDocument();
    expect(within(a!).getByText("house-rules")).toBeInTheDocument();
    expect(within(b!).getByText("docs")).toBeInTheDocument();
    expect(within(b!).getByText("42 tokens")).toBeInTheDocument();
    expect(within(b!).getByText("Not attached")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Preview specs/a.md" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("specs/a.md");
    expect(dialog).toHaveTextContent("100 tokens");
    expect(within(dialog).getByRole("heading", { name: "Rules" })).toBeInTheDocument();
  });

  it("AC-5: an error shows an error state with Retry instead of an empty list", async () => {
    query = { data: undefined, isLoading: false, isError: true, refetch };
    const user = userEvent.setup();
    renderCatalog();

    expect(screen.queryByText(/No documents in specs/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("AC-3: an empty repo shows the empty state; the filter narrows the list", async () => {
    const user = userEvent.setup();
    const view = renderCatalog();

    await user.type(screen.getByLabelText("Filter by path…"), "ADR");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("docs/adr/b.md")).toBeInTheDocument();
    view.unmount();

    query = { data: [], isLoading: false, isError: false, refetch };
    renderCatalog();
    expect(screen.getByText("No documents in specs/, docs/ or insights/")).toBeInTheDocument();
  });

  it("AC-22: the footer shows the file count and the token sum of all documents, whatever the filter", async () => {
    const user = userEvent.setup();
    renderCatalog();

    expect(screen.getByText("2 files · ≈ 142 tokens total")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Filter by path…"), "ADR");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("2 files · ≈ 142 tokens total")).toBeInTheDocument();
  });

  it("AC-5 / AC-22 (R2-5): after a failed background refetch the error state shows and the footer is hidden", () => {
    query = { data: FILES, isLoading: false, isError: true, refetch };
    renderCatalog();

    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.queryByText(/tokens total/)).not.toBeInTheDocument();
  });
});
