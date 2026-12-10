import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ProjectContextEntry, RunTrace } from "@devdigest/shared";
import messages from "../../../../../../../../../../messages/en/runs.json";
import { TraceBody } from "../TraceBody";
import { ProjectContextSection } from "./ProjectContextSection";

afterEach(cleanup);

const ENTRIES: ProjectContextEntry[] = [
  { path: "specs/a.md", source: { kind: "agent", name: "Security" }, tokens: 5000, status: "included" },
  { path: "docs/b.md", source: { kind: "skill", name: "house-rules" }, tokens: 4000, status: "over_budget" },
  { path: "insights/c.md", source: { kind: "skill", name: "house-rules" }, tokens: 0, status: "missing" },
  { path: "docs/d.md", source: { kind: "agent", name: "Security" }, tokens: 2000, status: "included" },
];
const SPECS = [
  '<untrusted source="specs/a.md">\n# Rule A\nno db imports\n</untrusted>',
  '<untrusted source="docs/d.md">\ntext of d\n</untrusted>',
].join("\n\n");

const wrap = (ui: React.ReactElement) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ runs: messages }}>
      {ui}
    </NextIntlClientProvider>,
  );

function trace(over: Partial<RunTrace["prompt_assembly"]>): RunTrace {
  return {
    config: { agent: "Security", version: "1", provider: "openai", model: "gpt-4.1", pr: 1, source: "local" },
    stats: { duration_ms: 1000, tokens_in: 1000, tokens_out: 100, findings: 0, grounding: "0/0 passed" },
    prompt_assembly: { system: "sys", memory: null, specs: null, user: "Review PR #1", ...over },
    tool_calls: [],
    raw_output: "{}",
    memory_pulled: [],
    specs_read: [],
    log: [],
  } as RunTrace;
}

describe("ProjectContextSection", () => {
  it("AC-17: lists every document with path, source, tokens and a status badge, under the section title", () => {
    wrap(<ProjectContextSection entries={ENTRIES} specs={SPECS} />);

    const section = screen.getByRole("region", { name: "Project context — attached specs" });
    expect(within(section).getByRole("heading", { name: "Project context — attached specs" })).toBeInTheDocument();
    const rows = ENTRIES.map((e) => within(section).getByText(e.path).parentElement as HTMLElement);
    expect(rows[0]).toHaveTextContent("agent: Security");
    expect(rows[0]).toHaveTextContent("included");
    expect(rows[1]).toHaveTextContent("skill: house-rules");
    expect(rows[1]).toHaveTextContent("over budget");
    expect(rows[2]).toHaveTextContent("missing");
  });

  it("AC-18: expanding an included document shows its injected text; dropped ones cannot expand", async () => {
    const user = userEvent.setup();
    wrap(<ProjectContextSection entries={ENTRIES} specs={SPECS} />);

    expect(screen.queryByText(/no db imports/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show injected text of specs/a.md" }));
    expect(screen.getByText(/no db imports/)).toHaveTextContent("# Rule A");
    await user.click(screen.getByRole("button", { name: "Show injected text of docs/d.md" }));
    expect(screen.getByText("text of d")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /docs\/b\.md/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /insights\/c\.md/ })).not.toBeInTheDocument();
  });

  it("AC-23: a block grouped by type (order differs from the entries) still gives each document its own text", async () => {
    const user = userEvent.setup();
    const grouped = [
      '### docs\n<untrusted source="docs/d.md">\ntext of d\n</untrusted>',
      '### specs\n<untrusted source="specs/a.md">\n# Rule A\nno db imports\n</untrusted>',
    ].join("\n\n");
    wrap(<ProjectContextSection entries={ENTRIES} specs={grouped} />);

    await user.click(screen.getByRole("button", { name: "Show injected text of specs/a.md" }));
    expect(screen.getByText(/no db imports/)).toHaveTextContent("# Rule A");
    await user.click(screen.getByRole("button", { name: "Show injected text of docs/d.md" }));
    expect(screen.getByText("text of d")).toBeInTheDocument();
    expect(screen.queryByText(/### /)).not.toBeInTheDocument();
  });

  it("AC-18: paths and text render as plain text, never as HTML", async () => {
    const user = userEvent.setup();
    const entries: ProjectContextEntry[] = [
      { path: "docs/<img src=x>.md", source: { kind: "agent", name: "A" }, tokens: 1, status: "included" },
    ];
    wrap(<ProjectContextSection entries={entries} specs={'<untrusted source="docs/_img src=x_.md">\n<b>bold</b>\n</untrusted>'} />);

    await user.click(screen.getByRole("button", { name: /Show injected text/ }));
    expect(screen.getByText("<b>bold</b>")).toBeInTheDocument();
    expect(screen.getByText("docs/<img src=x>.md")).toBeInTheDocument();
    expect(document.querySelector("img, b")).toBeNull();
  });
});

describe("ProjectContextSection: R5-3 raw block fallback", () => {
  it("R5-3: AC-18: when the block does not split per document, the raw specs text is shown below the list", () => {
    const broken = '<untrusted source="specs/a.md">\n# Rule A\n</untrusted>'; // 1 document, 2 included entries
    wrap(<ProjectContextSection entries={ENTRIES} specs={broken} />);

    const raw = screen.getByRole("group", { name: "Raw injected project context" });
    expect(raw).toHaveTextContent("# Rule A");
    expect(raw).toHaveTextContent("<untrusted source=\"specs/a.md\">");
    // per-document expanders are not offered when the split failed
    expect(screen.queryByRole("button", { name: /Show injected text/ })).not.toBeInTheDocument();
  });

  it("R5-3: no raw block when the split works or when there is no specs text", () => {
    const view = wrap(<ProjectContextSection entries={ENTRIES} specs={SPECS} />);
    expect(screen.queryByRole("group", { name: "Raw injected project context" })).not.toBeInTheDocument();
    view.unmount();
    wrap(<ProjectContextSection entries={ENTRIES} specs={null} />);
    expect(screen.queryByRole("group", { name: "Raw injected project context" })).not.toBeInTheDocument();
  });
});

describe("TraceBody project context placement", () => {
  it("AC-17: with project_context the section replaces the plain specs block", async () => {
    const user = userEvent.setup();
    wrap(<TraceBody trace={trace({ specs: SPECS, project_context: ENTRIES })} findings={[]} />);

    await user.click(screen.getByText("Prompt assembly"));
    expect(screen.getByRole("region", { name: "Project context — attached specs" })).toBeInTheDocument();
    expect(screen.queryByText("Project context (dynamic)")).not.toBeInTheDocument();
  });

  it("AC-19: section hidden when absent; an old trace keeps the plain specs block", async () => {
    const user = userEvent.setup();
    const view = wrap(<TraceBody trace={trace({})} findings={[]} />);
    await user.click(screen.getByText("Prompt assembly"));
    expect(screen.queryByRole("region", { name: "Project context — attached specs" })).not.toBeInTheDocument();
    expect(screen.queryByText("Project context (dynamic)")).not.toBeInTheDocument();
    view.unmount();

    wrap(<TraceBody trace={trace({ specs: SPECS })} findings={[]} />);
    await user.click(screen.getByText("Prompt assembly"));
    expect(screen.queryByRole("region", { name: "Project context — attached specs" })).not.toBeInTheDocument();
    expect(screen.getByText("Project context (dynamic)")).toBeInTheDocument();
  });
});
