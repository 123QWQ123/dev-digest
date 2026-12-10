import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import brief from "@/../messages/en/brief.json";
import type { BriefRisk } from "@devdigest/shared";
import { RiskAreas } from "./RiskAreas";
import { renderWithBrief } from "../../test-utils";

afterEach(cleanup);

const risk = (title: string, severity: BriefRisk["severity"], over: Partial<BriefRisk> = {}): BriefRisk => ({
  kind: "security",
  title,
  explanation: `why ${title}`,
  severity,
  file_refs: [],
  refs: [{ file: "src/a.ts", start_line: null, end_line: null }],
  ...over,
});

const CHANGED = new Set(["src/a.ts", "a", "a:12", "package.json"]);

function renderRisks(risks: BriefRisk[], onOpenFile = vi.fn()) {
  renderWithBrief(<RiskAreas risks={risks} changedFiles={CHANGED} onOpenFile={onOpenFile} />);
  return onOpenFile;
}

describe("RiskAreas", () => {
  it("AC-21: rows sorted high → medium → low (model order inside), severity as text, mono ref, max 8", () => {
    renderRisks([
      risk("L1", "low"),
      risk("H1", "high", { refs: [{ file: "src/a.ts", start_line: 12, end_line: 18 }] }),
      risk("M1", "medium", { refs: [{ file: "package.json", start_line: 34, end_line: 34 }] }),
      risk("H2", "high"),
    ]);
    const titles = screen.getAllByText(/^(L1|H1|M1|H2)$/).map((e) => e.textContent);
    expect(titles).toEqual(["H1", "H2", "M1", "L1"]);
    expect(screen.getAllByRole("img", { name: "High" })).toHaveLength(2);
    expect(screen.getByRole("img", { name: "Medium" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Low" })).toBeInTheDocument();
    expect(screen.getByText("src/a.ts:12-18")).toBeInTheDocument(); // range
    expect(screen.getByText("package.json:34")).toBeInTheDocument(); // single line
    expect(screen.getAllByText("src/a.ts")).toHaveLength(2); // path only (H2, L1)
    cleanup();

    renderRisks(Array.from({ length: 10 }, (_, i) => risk(`R${i}`, "medium")));
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
  });

  it("AC-27: no risks shows the empty text", () => {
    renderRisks([]);
    expect(screen.getByText("No notable risks flagged.")).toBeInTheDocument();
  });

  it("AC-29: the chevron expands the explanation and every reference", async () => {
    const user = userEvent.setup();
    renderRisks([
      risk("Auth", "high", {
        refs: [
          { file: "src/a.ts", start_line: 1, end_line: 2 },
          { file: "package.json", start_line: null, end_line: null },
        ],
      }),
    ]);
    const chevron = screen.getByRole("button", { name: "Show details" });
    expect(chevron).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("why Auth")).not.toBeInTheDocument();

    await user.click(chevron);
    expect(chevron).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("why Auth")).toBeInTheDocument();
    const refs = within(screen.getByRole("list", { name: "File references" }));
    expect(refs.getByText("src/a.ts:1-2")).toBeInTheDocument();
    expect(refs.getByText("package.json")).toBeInTheDocument();
  });

  it("AC-30: a changed-file ref opens the diff at its structured target; a blast-only ref stays with a note", async () => {
    const user = userEvent.setup();
    const onOpenFile = renderRisks([
      risk("Changed", "high", { refs: [{ file: "src/a.ts", start_line: 7, end_line: 9 }] }),
      risk("Blast", "medium", { refs: [{ file: "src/caller.ts", start_line: 3, end_line: 3 }] }),
    ]);
    await user.click(screen.getByText("src/a.ts:7-9"));
    expect(onOpenFile.mock.calls).toEqual([[{ file: "src/a.ts", line: 7 }]]);

    await user.click(screen.getByText("src/caller.ts:3"));
    expect(onOpenFile).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("File not in this PR's diff");
  });

  it("AC-30: a file literally named `a:12` and a ref to `a` line 12 navigate to different targets", async () => {
    const user = userEvent.setup();
    const onOpenFile = renderRisks([
      risk("Named", "high", { refs: [{ file: "a:12", start_line: null, end_line: null }] }),
      risk("Lined", "medium", { refs: [{ file: "a", start_line: 12, end_line: 12 }] }),
    ]);
    const [named, lined] = screen.getAllByRole("button", { name: /^a:12$/ });
    await user.click(named!);
    await user.click(lined!);
    expect(onOpenFile.mock.calls).toEqual([[{ file: "a:12", line: null }], [{ file: "a", line: 12 }]]);
  });

  it("R1-1: a prototype-member kind (constructor / toString) renders the fallback icon instead of crashing", () => {
    renderRisks([risk("Proto", "high", { kind: "constructor" }), risk("Proto2", "low", { kind: "toString" })]);
    expect(screen.getByText("Proto")).toBeInTheDocument();
    expect(screen.getByText("Proto2")).toBeInTheDocument();
    expect(screen.getAllByRole("img").length).toBe(2);
  });

  it("R2-6: the not-in-diff note lives in an always-mounted status region and resets for a regenerated brief", async () => {
    const user = userEvent.setup();
    const blastRisk = (title: string) =>
      risk(title, "high", { refs: [{ file: "src/caller.ts", start_line: 3, end_line: 3 }] });
    const first = [blastRisk("Old")];
    const view = renderWithBrief(<RiskAreas risks={first} changedFiles={CHANGED} onOpenFile={vi.fn()} />);
    const region = screen.getByRole("status");
    expect(region).toBeEmptyDOMElement();
    await user.click(screen.getByText("src/caller.ts:3"));
    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent("File not in this PR's diff");

    view.rerender(
      <NextIntlClientProvider locale="en" messages={{ brief }}>
        <RiskAreas risks={[blastRisk("New")]} changedFiles={CHANGED} onOpenFile={vi.fn()} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("status")).toBe(region);
    expect(region).toBeEmptyDOMElement();
  });

  it("R2-7: expanded state does not carry over to a different risk after regeneration", async () => {
    const user = userEvent.setup();
    const view = renderWithBrief(
      <RiskAreas risks={[risk("Same title", "high", { explanation: "first reason" })]} changedFiles={CHANGED} onOpenFile={vi.fn()} />,
    );
    await user.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.getByText("first reason")).toBeInTheDocument();

    view.rerender(
      <NextIntlClientProvider locale="en" messages={{ brief }}>
        <RiskAreas risks={[risk("Same title", "high", { explanation: "second reason" })]} changedFiles={CHANGED} onOpenFile={vi.fn()} />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText("second reason")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show details" })).toHaveAttribute("aria-expanded", "false");
  });
});
