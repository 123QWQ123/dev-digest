import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../messages/en/agents.json";

const MODELS: Record<string, { id: string }[]> = {
  openai: [{ id: "gpt-4o-mini" }, { id: "gpt-4.1" }],
  anthropic: [{ id: "claude-sonnet-5-5" }, { id: "claude-haiku-5-5" }],
  openrouter: [],
};
const mutateAsync = vi.fn(async (_body: unknown) => ({ id: "new-agent" }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/hooks/agents", () => ({
  useCreateAgent: () => ({ mutateAsync, isPending: false }),
  useProviderModels: (provider: string) => ({ data: MODELS[provider], isLoading: false }),
}));

import { CreateAgentModal } from "./CreateAgentModal";

afterEach(() => {
  cleanup();
  mutateAsync.mockClear();
});

function renderModal() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ agents: messages }}>
      <CreateAgentModal onClose={() => {}} />
    </NextIntlClientProvider>,
  );
}

describe("CreateAgentModal model picker", () => {
  it("preselects the default model from the provider's live list", () => {
    renderModal();
    expect(screen.getByText("gpt-4.1")).toBeInTheDocument();
  });

  it("switching provider resets the model to that provider's list and offers it as a dropdown", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.selectOptions(screen.getByDisplayValue("openai"), "anthropic");
    expect(screen.queryByText("gpt-4.1")).not.toBeInTheDocument();

    await user.click(screen.getByText("claude-sonnet-5-5"));
    await user.click(screen.getByRole("button", { name: "claude-haiku-5-5" }));
    await user.click(screen.getByRole("button", { name: /Create agent/ }));

    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "anthropic", model: "claude-haiku-5-5" }),
    );
  });

  it("disables Create and shows the API-key hint when the provider lists no models", async () => {
    const user = userEvent.setup();
    renderModal();
    await user.selectOptions(screen.getByDisplayValue("openai"), "openrouter");
    expect(screen.getByText(/set the openrouter API key/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create agent/ })).toBeDisabled();
  });
});
