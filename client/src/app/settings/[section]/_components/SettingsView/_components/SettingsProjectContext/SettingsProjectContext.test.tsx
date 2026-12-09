import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../../messages/en/settings.json";

const mutate = vi.fn();
let settingsData: Record<string, unknown> | undefined;
vi.mock("@/lib/hooks/core", () => ({
  useSettings: () => ({ data: settingsData }),
  useUpdateSettings: () => ({ mutate, isPending: false, isSuccess: false }),
}));

import { SettingsProjectContext } from "./SettingsProjectContext";

function renderSection() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ settings: messages }}>
      <SettingsProjectContext />
    </NextIntlClientProvider>,
  );
}

afterEach(cleanup);
beforeEach(() => {
  mutate.mockReset();
  settingsData = {};
});

const LABEL = "Project context budget (tokens)";

describe("SettingsProjectContext", () => {
  it("AC-16: the field shows 8000 when unset and the saved value otherwise", () => {
    renderSection();
    expect(screen.getByLabelText(LABEL)).toHaveValue("8000");
    cleanup();

    settingsData = { project_context_budget: 12000 };
    renderSection();
    expect(screen.getByLabelText(LABEL)).toHaveValue("12000");
  });

  it("AC-16: saves whole numbers 0 and 100000", async () => {
    const user = userEvent.setup();
    renderSection();
    const field = screen.getByLabelText(LABEL);

    await user.clear(field);
    await user.type(field, "0");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(mutate).toHaveBeenLastCalledWith({ project_context_budget: 0 }, expect.anything());

    await user.clear(field);
    await user.type(field, "100000");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(mutate).toHaveBeenLastCalledWith({ project_context_budget: 100000 }, expect.anything());
    expect(mutate).toHaveBeenCalledTimes(2);
  });

  it("AC-16: -1, 100001 and 1.5 show an error and send nothing", async () => {
    const user = userEvent.setup();
    renderSection();
    const field = screen.getByLabelText(LABEL);

    for (const bad of ["-1", "100001", "1.5"]) {
      await user.clear(field);
      await user.type(field, bad);
      await user.click(screen.getByRole("button", { name: "Save" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("whole number from 0 to 100000");
    }
    expect(mutate).not.toHaveBeenCalled();
  });
});
