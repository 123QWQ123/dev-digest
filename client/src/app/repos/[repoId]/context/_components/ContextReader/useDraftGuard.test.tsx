import React from "react";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

import { useDraftGuard } from "./useDraftGuard";

function Harness({ dirty, action, discardDraft }: { dirty: boolean; action: () => void; discardDraft: () => void }) {
  const g = useDraftGuard(dirty, discardDraft);
  return (
    <div>
      <button type="button" onClick={() => g.guard(action)}>
        act
      </button>
      <a href="/somewhere/else">pulls</a>
      <a href="https://example.com/x">external</a>
      <a href="/somewhere/else" target="_blank">
        new tab
      </a>
      {g.confirmOpen && (
        <div role="dialog">
          <button type="button" onClick={g.discard}>
            Discard
          </button>
          <button type="button" onClick={g.keepEditing}>
            Keep editing
          </button>
        </div>
      )}
    </div>
  );
}

const beforeUnloadPrevented = () => {
  const e = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

beforeEach(() => push.mockReset());
afterEach(cleanup);

describe("useDraftGuard", () => {
  it("AC-20: with a clean draft the action runs at once, no dialog, no leave-page prompt, links are untouched", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(<Harness dirty={false} action={action} discardDraft={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "act" }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(beforeUnloadPrevented()).toBe(false);

    await user.click(screen.getByRole("link", { name: "pulls" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("AC-20: with a dirty draft the action waits for Discard; Keep editing cancels it", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    const discardDraft = vi.fn();
    render(<Harness dirty action={action} discardDraft={discardDraft} />);

    await user.click(screen.getByRole("button", { name: "act" }));
    expect(action).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(action).not.toHaveBeenCalled();
    expect(discardDraft).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "act" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(discardDraft).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("AC-20: with a dirty draft the browser's leave-page prompt is armed, and an in-app link click asks first then navigates after Discard", async () => {
    const user = userEvent.setup();
    render(<Harness dirty action={vi.fn()} discardDraft={vi.fn()} />);

    expect(beforeUnloadPrevented()).toBe(true);

    await user.click(screen.getByRole("link", { name: "pulls" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(push).toHaveBeenCalledWith("/somewhere/else");
  });

  it("AC-20: external links and links that open a new tab are not intercepted", async () => {
    const user = userEvent.setup();
    render(<Harness dirty action={vi.fn()} discardDraft={vi.fn()} />);

    await user.click(screen.getByRole("link", { name: "external" }));
    await user.click(screen.getByRole("link", { name: "new tab" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
