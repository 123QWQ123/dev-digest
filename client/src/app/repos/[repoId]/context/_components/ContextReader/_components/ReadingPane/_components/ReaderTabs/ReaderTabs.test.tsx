import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReaderTabs } from "./ReaderTabs";

const TABS = [
  { id: "preview", label: "Preview" },
  { id: "edit", label: "Edit" },
  { id: "extra", label: "Extra", disabled: true },
];

function Harness() {
  const [value, setValue] = React.useState("preview");
  return (
    <ReaderTabs tabs={TABS} value={value} onChange={setValue} label="Document view">
      <p>panel for {value}</p>
    </ReaderTabs>
  );
}

afterEach(cleanup);

describe("ReaderTabs", () => {
  it("AC-10: Preview is selected first; arrow keys, Home and End move between enabled tabs and skip disabled ones", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByRole("tablist", { name: "Document view" })).toBeInTheDocument();
    const preview = screen.getByRole("tab", { name: "Preview" });
    const edit = screen.getByRole("tab", { name: "Edit" });
    expect(preview).toHaveAttribute("aria-selected", "true");
    expect(preview).toHaveAttribute("tabindex", "0");
    expect(edit).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("panel for preview");
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("Preview");

    preview.focus();
    await user.keyboard("{ArrowRight}");
    expect(edit).toHaveAttribute("aria-selected", "true");
    expect(edit).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("panel for edit");

    await user.keyboard("{ArrowRight}"); // the disabled tab is skipped, wraps to Preview
    expect(preview).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{End}");
    expect(edit).toHaveFocus();
    await user.keyboard("{Home}");
    expect(preview).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(edit).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Extra" })).toBeDisabled();
  });
});
