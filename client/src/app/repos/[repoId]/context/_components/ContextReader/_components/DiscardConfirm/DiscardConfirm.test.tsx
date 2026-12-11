import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import contextMessages from "@/../messages/en/context.json";
import { DiscardConfirm } from "./DiscardConfirm";

function Harness({ onDiscard }: { onDiscard: () => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <NextIntlClientProvider locale="en" messages={{ context: contextMessages }}>
      <button type="button" onClick={() => setOpen(true)}>
        trigger
      </button>
      {open && <DiscardConfirm onDiscard={onDiscard} onKeepEditing={() => setOpen(false)} />}
    </NextIntlClientProvider>
  );
}

afterEach(cleanup);

describe("DiscardConfirm", () => {
  it("AC-20: asks 'Discard your unsaved changes?', traps Tab, closes on Esc as Keep editing and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<Harness onDiscard={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "trigger" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Discard your unsaved changes?");
    const keep = screen.getByRole("button", { name: "Keep editing" });
    expect(keep).toHaveFocus();

    // Tab cycles Keep editing -> Discard -> (wraps) the modal's close button -> ... never leaves the dialog
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
    }

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "trigger" })).toHaveFocus();
  });

  it("AC-20: Discard confirms", async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn();
    render(<Harness onDiscard={onDiscard} />);

    await user.click(screen.getByRole("button", { name: "trigger" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });
});
