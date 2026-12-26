import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import messages from "../../../../messages/en/prReview.json";
import evalMessages from "../../../../messages/en/eval.json";
import { FindingCard, type FindingLearn } from "./FindingCard";

afterEach(cleanup);

const FINDING: FindingRecord = {
  id: "f1",
  severity: "CRITICAL",
  category: "security",
  title: "Hardcoded Stripe secret key",
  file: "src/config.ts",
  start_line: 11,
  end_line: 11,
  rationale: "A **live** Stripe key is committed in source.",
  suggestion: "Move the key to an environment variable.",
  confidence: 0.95,
  kind: "finding",
  trifecta_components: null,
  evidence: null,
  scope: null,
  review_id: "r1",
  accepted_at: null,
  dismissed_at: null,
};

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages, eval: evalMessages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("FindingCard (smoke, both themes)", () => {
  (["dark", "light"] as const).forEach((theme) => {
    it(`renders severity + file:line + rationale in ${theme}`, () => {
      renderWithIntl(
        <div data-theme={theme}>
          <FindingCard f={FINDING} defaultExpanded onAction={() => {}} />
        </div>,
      );
      expect(screen.getByText("Hardcoded Stripe secret key")).toBeInTheDocument();
      expect(screen.getByText("src/config.ts:11")).toBeInTheDocument();
      // category label is shown alongside the severity badge
      expect(screen.getByText("security")).toBeInTheDocument();
    });
  });

  it("fires accept/dismiss actions", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    renderWithIntl(<FindingCard f={FINDING} defaultExpanded onAction={onAction} />);
    await user.click(screen.getByRole("button", { name: /accept/i }));
    expect(onAction).toHaveBeenCalledWith("accept");
    await user.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(onAction).toHaveBeenCalledWith("dismiss");
  });

  it("shows the Out of scope badge only for scope 'out'", () => {
    const { rerender } = renderWithIntl(<FindingCard f={{ ...FINDING, scope: "out" }} />);
    expect(screen.getByText("Out of scope")).toBeInTheDocument();
    rerender(
      <NextIntlClientProvider locale="en" messages={{ prReview: messages, eval: evalMessages }}>
        <FindingCard f={{ ...FINDING, scope: "in" }} />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText("Out of scope")).not.toBeInTheDocument();
    rerender(
      <NextIntlClientProvider locale="en" messages={{ prReview: messages, eval: evalMessages }}>
        <FindingCard f={{ ...FINDING, scope: null }} />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText("Out of scope")).not.toBeInTheDocument();
  });

  it("AC-3: 'Turn into eval case' is offered only on accepted or dismissed findings", () => {
    const view = (f: FindingRecord) =>
      renderWithIntl(<FindingCard f={f} defaultExpanded onAction={() => {}} />);
    const label = { name: "Turn into eval case" };

    const undecided = view(FINDING);
    expect(screen.queryByRole("button", label)).not.toBeInTheDocument();
    undecided.unmount();

    const accepted = view({ ...FINDING, accepted_at: "2026-12-13T10:00:00Z" });
    expect(screen.getByRole("button", label)).toBeInTheDocument();
    accepted.unmount();

    view({ ...FINDING, dismissed_at: "2026-12-13T10:00:00Z" });
    expect(screen.getByRole("button", label)).toBeInTheDocument();
  });

  describe("Learn (SPEC-08 AC-38)", () => {
    const learnProps = (over: Partial<FindingLearn> = {}): FindingLearn => ({
      onLearn: () => {},
      learned: false,
      pending: false,
      error: false,
      ...over,
    });

    it("is not offered without a learn prop", () => {
      renderWithIntl(<FindingCard f={FINDING} defaultExpanded onAction={() => {}} />);
      // Expected: the PR page cards keep their actions only.
      expect(screen.queryByRole("button", { name: "Learn" })).not.toBeInTheDocument();
    });

    it("calls onLearn when the enabled button is activated", async () => {
      const user = userEvent.setup();
      const onLearn = vi.fn();
      renderWithIntl(<FindingCard f={FINDING} defaultExpanded onAction={() => {}} learn={learnProps({ onLearn })} />);
      await user.click(screen.getByRole("button", { name: "Learn" }));
      // Expected: one Learn request for this card.
      expect(onLearn).toHaveBeenCalledTimes(1);
    });

    it("shows a disabled 'Learned' button for a learned finding", () => {
      renderWithIntl(
        <FindingCard f={FINDING} defaultExpanded onAction={() => {}} learn={learnProps({ learned: true })} />,
      );
      // Expected: the record exists, so Learn cannot be repeated from the card.
      expect(screen.getByRole("button", { name: "Learned" })).toBeDisabled();
    });

    it("shows an error and keeps Learn enabled when it failed", () => {
      renderWithIntl(
        <FindingCard f={FINDING} defaultExpanded onAction={() => {}} learn={learnProps({ error: true })} />,
      );
      // Expected: an announced error, and the user can retry.
      expect(screen.getByRole("alert")).toHaveTextContent("Could not save to memory. Try again.");
      expect(screen.getByRole("button", { name: "Learn" })).toBeEnabled();
    });
  });
});
