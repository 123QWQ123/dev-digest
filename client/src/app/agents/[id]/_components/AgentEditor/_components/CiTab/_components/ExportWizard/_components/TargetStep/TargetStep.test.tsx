import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import messages from "@/../messages/en/ci.json";
import { TargetStep } from "./TargetStep";

// The network boundary: the real useRepos runs and gets an empty repo list.
vi.mock("@/lib/api", () => ({ api: { get: vi.fn(async () => []) } }));

function renderStep() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ ci: messages }}>
        <TargetStep repoId="" onRepo={() => undefined} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe("TargetStep (AC-3, PDF p.29)", () => {
  it("offers GitHub Actions as the only target", () => {
    renderStep();
    // Expected: the one target that has a generator is shown, selected and marked recommended.
    expect(screen.getByRole("button", { name: /GitHub Actions/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("recommended")).toBeInTheDocument();
  });

  it("does not show targets without a generator", () => {
    renderStep();
    // Expected: PDF p.29 allows other targets only when their generators exist — none do, so none is shown.
    expect(screen.queryByText("CircleCI")).toBeNull();
    expect(screen.queryByText("Jenkins")).toBeNull();
    expect(screen.queryByText("Generic CLI")).toBeNull();
    expect(screen.queryByText("soon")).toBeNull();
  });
});
